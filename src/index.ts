import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import axios from "axios";
import fs from "fs";
import path from "path";

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(cors({ origin: "*" }));
app.use(express.json());

// =====================================================
// 🔧 Переменные и токены
// =====================================================
let ACCESS_TOKEN = process.env.HH_ACCESS_TOKEN!;
const REFRESH_TOKEN = process.env.HH_REFRESH_TOKEN!;
const CLIENT_ID = process.env.HH_CLIENT_ID!;
const CLIENT_SECRET = process.env.HH_CLIENT_SECRET!;
const RESUME_ID = process.env.HH_RESUME_ID!;

// =====================================================
// 📂 Логирование — сохраняем в logs.json
// =====================================================
interface VacancyResponseLog {
    id: string;
    vacancyId: string;
    timestamp: string;
    status: "success" | "fail";
    error?: string;
}

const LOGS_FILE = path.join(process.cwd(), "logs.json");
let logs: VacancyResponseLog[] = [];

// Загружаем старые логи при запуске
try {
    if (fs.existsSync(LOGS_FILE)) {
        logs = JSON.parse(fs.readFileSync(LOGS_FILE, "utf8"));
        console.log(`📜 Загружено логов: ${logs.length}`);
    }
} catch (err) {
    console.error("❌ Ошибка чтения logs.json:", err);
}

// Функция сохранения логов
function saveLogs() {
    try {
        fs.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2));
    } catch (err) {
        console.error("❌ Ошибка сохранения логов:", err);
    }
}

let autoRespondRuns = 0;
let lastRunTime = "";

// =====================================================
// ♻️ Обновление access_token
// =====================================================
async function refreshAccessToken() {
    try {
        const params = new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: REFRESH_TOKEN,
            client_id: CLIENT_ID,
            client_secret: CLIENT_SECRET,
        });

        const res = await axios.post("https://api.hh.ru/token", params.toString(), {
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });

        ACCESS_TOKEN = res.data.access_token;
        console.log("🔄 Access token обновлён", new Date().toLocaleTimeString());
    } catch (err: any) {
        console.error("❌ Ошибка обновления токена:", err.response?.data || err.message);
    }
}
setInterval(refreshAccessToken, 30 * 60 * 1000);

// =====================================================
// 🔐 Авторизация HH
// =====================================================
app.get("/auth", (req, res) => {
    const authUrl = `https://hh.ru/oauth/authorize?response_type=code&client_id=${CLIENT_ID}&redirect_uri=${process.env.HH_REDIRECT_URI}`;
    res.redirect(authUrl);
});

app.get("/callback", async (req, res) => {
    const code = req.query.code as string | undefined;
    if (!code) return res.status(400).send("Code отсутствует");

    try {
        const params = new URLSearchParams({
            grant_type: "authorization_code",
            client_id: CLIENT_ID,
            client_secret: CLIENT_SECRET,
            redirect_uri: process.env.HH_REDIRECT_URI!,
            code,
        });

        const response = await axios.post("https://api.hh.ru/token", params.toString(), {
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "User-Agent": "hh-agent-demo/1.0",
            },
        });

        console.log("✅ Токены получены:", response.data);

        res.send(`
            <html><body style="font-family:sans-serif">
            <h2>Авторизация успешна ✅</h2>
            <pre>${JSON.stringify(response.data, null, 2)}</pre>
            <p>Скопируй <strong>access_token</strong> и <strong>refresh_token</strong> в .env</p>
            </body></html>
        `);
    } catch (err: any) {
        console.error("❌ Ошибка при получении токена:", err.response?.data || err.message);
        res.status(500).send(`<pre>${JSON.stringify(err.response?.data || err.message, null, 2)}</pre>`);
    }
});

// =====================================================
// 📄 Получение резюме
// =====================================================
app.get("/resumes", async (req, res) => {
    try {
        const response = await axios.get("https://api.hh.ru/resumes/mine", {
            headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "User-Agent": "hh-agent-demo/1.0" },
        });
        res.json(response.data);
    } catch (err: any) {
        console.error(err.response?.data || err.message);
        res.status(500).json(err.response?.data || { message: err.message });
    }
});

// =====================================================
// 🔎 Поиск вакансий
// =====================================================
app.get("/vacancies", async (req, res) => {
    const query = (req.query.q as string) || "frontend";
    try {
        const response = await axios.get("https://api.hh.ru/vacancies", {
            params: { text: query, per_page: 20 },
            headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "User-Agent": "hh-agent-demo/1.0" },
        });
        res.json(response.data);
    } catch (err: any) {
        console.error("❌ Ошибка при поиске вакансий:", err.response?.data || err.message);
        res.status(500).json(err.response?.data || { message: err.message });
    }
});

// =====================================================
// 💬 Отклик на вакансию
// =====================================================
app.post("/respond/:vacancyId", async (req, res) => {
    const vacancyId = String(req.params.vacancyId);

    if (!vacancyId || !RESUME_ID || !ACCESS_TOKEN) {
        return res.status(400).json({ message: "Vacancy id, resume id или access token отсутствуют" });
    }

    const coverLetter = `Здравствуйте! Меня очень заинтересовала ваша вакансия, и я хотел бы предложить свои навыки для работы в вашей команде.`;

    try {
        const params = new URLSearchParams();
        params.append("vacancy_id", vacancyId);
        params.append("resume_id", RESUME_ID);
        params.append("message", coverLetter);

        const response = await axios.post("https://api.hh.ru/negotiations", params.toString(), {
            headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "Content-Type": "application/x-www-form-urlencoded" },
        });

        logs.push({
            id: Math.random().toString(36).substring(2, 9),
            vacancyId,
            timestamp: new Date().toISOString(),
            status: "success",
        });
        saveLogs();

        console.log(`✅ Отклик на вакансию ${vacancyId} выполнен`);
        res.json({ success: true, data: response.data });
    } catch (err: any) {
        logs.push({
            id: Math.random().toString(36).substring(2, 9),
            vacancyId,
            timestamp: new Date().toISOString(),
            status: "fail",
            error: err.response?.data?.description || err.message,
        });
        saveLogs();

        console.error(`❌ Ошибка отклика на вакансию ${vacancyId}:`, err.response?.data || err.message);
        res.status(err.response?.status || 500).json(err.response?.data || { message: err.message });
    }
});

// =====================================================
// 🤖 Авто-отклик на удалённые вакансии
// =====================================================
const respondedVacancies = new Set<string>();
const VACANCY_CHECK_INTERVAL = 8 * 60 * 60 * 1000; // 8 часов
const RESPONSE_INTERVAL = 15 * 1000; // 15 секунд
const MAX_RESPONSES = 20;

async function autoRespond() {
    autoRespondRuns++;
    lastRunTime = new Date().toISOString();

    console.log("🔄 Запуск авто-отклика на 20 удалённых вакансий (до 300 проверок)...");

    let totalVacancies = 0;
    let count = 0;

    try {
        // Перебор первых 3 страниц (0, 1, 2)
        for (let page = 0; page < 3; page++) {
            if (count >= MAX_RESPONSES) break; // если уже сделали 20 откликов — выходим

            const res = await axios.get("https://api.hh.ru/vacancies", {
                params: { text: "frontend", per_page: 100, page },
                headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "User-Agent": "hh-agent-demo/1.0" },
            });

            const vacancies = res.data.items || [];
            totalVacancies += vacancies.length;

            for (const vac of vacancies) {
                if (count >= MAX_RESPONSES) break;
                if (!vac.schedule || vac.schedule.id !== "remote") continue;

                const id = vac.id.toString();
                if (respondedVacancies.has(id)) continue;

                const coverLetter = `Здравствуйте! Меня очень заинтересовала ваша вакансия.`;

                try {
                    const params = new URLSearchParams();
                    params.append("vacancy_id", id);
                    params.append("resume_id", RESUME_ID);
                    params.append("message", coverLetter);

                    await axios.post("https://api.hh.ru/negotiations", params.toString(), {
                        headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "Content-Type": "application/x-www-form-urlencoded" },
                    });

                    logs.push({
                        id: Math.random().toString(36).substring(2, 9),
                        vacancyId: id,
                        timestamp: new Date().toISOString(),
                        status: "success",
                    });
                    saveLogs();

                    console.log(`✅ Авто-отклик на вакансию ${id} прошёл успешно`);
                    respondedVacancies.add(id);
                    count++;
                } catch (err: any) {
                    logs.push({
                        id: Math.random().toString(36).substring(2, 9),
                        vacancyId: id,
                        timestamp: new Date().toISOString(),
                        status: "fail",
                        error: err.response?.data?.description || err.message,
                    });
                    saveLogs();

                    console.error(`❌ Ошибка отклика на вакансию ${id}:`, err.response?.data || err.message);
                }

                await new Promise((resolve) => setTimeout(resolve, RESPONSE_INTERVAL)); // пауза 15 секунд
            }
        }

        console.log(`🔹 Авто-отклик завершён. Проверено ${totalVacancies} вакансий, откликов: ${count}`);
    } catch (err: any) {
        console.error("❌ Ошибка при получении вакансий:", err.response?.data || err.message);
    }
}


// =====================================================
// 🌐 Endpoint для фронта
// =====================================================
app.get("/logs", (req, res) => {
    res.json({
        logs,
        runCount: autoRespondRuns,
        lastRun: lastRunTime,
    });
});

app.get("/run-bot", (req, res) => {
    // мгновенный ответ cron, без тела и без вывода
    res.status(204).end();

    // фоновой запуск без логов и без зацикливания
    (async () => {
        try {
            // временно полностью отключаем любой вывод
            const noop = () => {};
            const original = {
                log: console.log,
                error: console.error,
                warn: console.warn,
                info: console.info,
            };
            console.log = noop;
            console.error = noop;
            console.warn = noop;
            console.info = noop;

            await autoRespond(); // выполняем один цикл автооткликов

            // восстанавливаем консоль после выполнения
            console.log = original.log;
            console.error = original.error;
            console.warn = original.warn;
            console.info = original.info;
        } catch {
            // ничего не логируем сюда — cron не должен видеть даже ошибок
        }
    })();
});




// =====================================================
// 🚀 Старт сервера
// =====================================================
app.listen(port, () => {
    console.log(`🚀 Сервер запущен: http://localhost:${port}`);
});