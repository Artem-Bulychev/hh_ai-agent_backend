"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const dotenv_1 = __importDefault(require("dotenv"));
const cors_1 = __importDefault(require("cors"));
const axios_1 = __importDefault(require("axios"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
// @ts-ignore
const db_1 = __importDefault(require("../db"));
dotenv_1.default.config();
const app = (0, express_1.default)();
const port = process.env.PORT || 3000;
app.use((0, cors_1.default)({ origin: "*" }));
app.use(express_1.default.json());
// =====================================================
// 🔧 Переменные и токены
// =====================================================
let ACCESS_TOKEN = process.env.HH_ACCESS_TOKEN;
const REFRESH_TOKEN = process.env.HH_REFRESH_TOKEN;
const CLIENT_ID = process.env.HH_CLIENT_ID;
const CLIENT_SECRET = process.env.HH_CLIENT_SECRET;
const RESUME_ID = process.env.HH_RESUME_ID;
const LOGS_FILE = path_1.default.join(process.cwd(), "logs.json");
let logs = [];
// Загружаем старые логи при запуске
try {
    if (fs_1.default.existsSync(LOGS_FILE)) {
        logs = JSON.parse(fs_1.default.readFileSync(LOGS_FILE, "utf8"));
        console.log(`📜 Загружено логов: ${logs.length}`);
    }
}
catch (err) {
    console.error("❌ Ошибка чтения logs.json:", err);
}
// Функция сохранения логов
function saveLogs() {
    try {
        fs_1.default.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2));
    }
    catch (err) {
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
        const res = await axios_1.default.post("https://api.hh.ru/token", params.toString(), {
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
        });
        ACCESS_TOKEN = res.data.access_token;
        console.log("🔄 Access token обновлён", new Date().toLocaleTimeString());
    }
    catch (err) {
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
    const code = req.query.code;
    if (!code)
        return res.status(400).send("Code отсутствует");
    try {
        const params = new URLSearchParams({
            grant_type: "authorization_code",
            client_id: CLIENT_ID,
            client_secret: CLIENT_SECRET,
            redirect_uri: process.env.HH_REDIRECT_URI,
            code,
        });
        const response = await axios_1.default.post("https://api.hh.ru/token", params.toString(), {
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
    }
    catch (err) {
        console.error("❌ Ошибка при получении токена:", err.response?.data || err.message);
        res.status(500).send(`<pre>${JSON.stringify(err.response?.data || err.message, null, 2)}</pre>`);
    }
});
// =====================================================
// 📄 Получение резюме
// =====================================================
app.get("/resumes", async (req, res) => {
    try {
        const response = await axios_1.default.get("https://api.hh.ru/resumes/mine", {
            headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "User-Agent": "hh-agent-demo/1.0" },
        });
        res.json(response.data);
    }
    catch (err) {
        console.error(err.response?.data || err.message);
        res.status(500).json(err.response?.data || { message: err.message });
    }
});
// =====================================================
// 🔎 Поиск вакансий
// =====================================================
app.get("/vacancies", async (req, res) => {
    const query = req.query.q || "frontend";
    try {
        const response = await axios_1.default.get("https://api.hh.ru/vacancies", {
            params: { text: query, per_page: 20 },
            headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "User-Agent": "hh-agent-demo/1.0" },
        });
        res.json(response.data);
    }
    catch (err) {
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
        const response = await axios_1.default.post("https://api.hh.ru/negotiations", params.toString(), {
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
    }
    catch (err) {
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
const respondedVacancies = new Set();
const VACANCY_CHECK_INTERVAL = 8 * 60 * 60 * 1000; // 8 часов
const RESPONSE_INTERVAL = 15 * 1000; // 15 секунд
const MAX_RESPONSES = 20;
let isBotRunning = false;
async function autoRespond() {
    if (isBotRunning) {
        console.log("⚠️ Бот уже запущен, повторный запуск пропущен.");
        return;
    }
    isBotRunning = true;
    autoRespondRuns++;
    lastRunTime = new Date().toISOString();
    console.log("🤖 Авто-отклик запущен...");
    try {
        const { data } = await axios_1.default.get("https://api.hh.ru/vacancies", {
            params: { text: "frontend", per_page: 50 },
            headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "User-Agent": "hh-agent-demo/1.0" },
        });
        const vacancies = data.items || [];
        console.log(`📄 Получено вакансий: ${vacancies.length}`);
        let responses = 0;
        for (const vac of vacancies) {
            // 🔹 оставляем только remote
            if (!vac.schedule || vac.schedule.id !== "remote")
                continue;
            const id = vac.id.toString();
            if (respondedVacancies.has(id))
                continue;
            console.log("🏷 Вакансия:", vac.name, "| ID:", id, "| Компания:", vac.employer?.name);
            let status = "fail";
            let errorMsg = undefined;
            try {
                const params = new URLSearchParams();
                params.append("vacancy_id", id);
                params.append("resume_id", RESUME_ID);
                params.append("message", "Здравствуйте! Меня заинтересовала ваша вакансия.");
                await axios_1.default.post("https://api.hh.ru/negotiations", params.toString(), {
                    headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "Content-Type": "application/x-www-form-urlencoded" },
                });
                status = "success";
                console.log(`✅ Отклик отправлен на вакансию: ${id}`);
                responses++;
            }
            catch (err) {
                errorMsg = err.response?.data?.description || err.message;
                console.error(`❌ Ошибка отклика на ${id}:`, errorMsg);
            }
            const logEntry = {
                id: Math.random().toString(36).substring(2, 9),
                vacancyId: id,
                timestamp: new Date().toISOString(),
                status,
                error: errorMsg,
            };
            logs.push(logEntry);
            saveLogs();
            await db_1.default.query("INSERT INTO responses (vacancy, company, status) VALUES ($1, $2, $3)", 
            // @ts-ignore
            [vacancy, company, status]);
            respondedVacancies.add(id);
            await new Promise(r => setTimeout(r, RESPONSE_INTERVAL));
        }
        console.log(`✅ Завершено: ${responses} успешных откликов отправлено.`);
    }
    catch (err) {
        console.error("❌ Ошибка автоответчика:", err);
    }
    finally {
        isBotRunning = false;
        botStatus = "done";
    }
}
// =====================================================
// 🌐 Endpoint для фронта — логи
// =====================================================
app.get("/logs", (req, res) => {
    try {
        // @ts-ignore
        const result = await db_1.default.query("SELECT * FROM responses ORDER BY id DESC");
        const allResponses = result.rows;
        const totalSuccess = allResponses.filter((r) => r.status === "success").length;
        const totalFail = allResponses.filter((r) => r.status === "fail").length;
        res.json({
            logs: allResponses,
            runCount: allResponses.length,
            // @ts-ignore
            lastRun: allResponses.length > 0 ? allResponses[allResponses.length - 1].created_at : null,
            totalSuccess,
            totalFail,
        });
    }
    catch (err) {
        console.error("❌ Ошибка получения логов из БД:", err);
        res.status(500).json({ message: "Ошибка получения логов" });
    }
});
// =====================================================
// 📊 Аналитика
// =====================================================
app.get("/analytics", (req, res) => {
    try {
        const allResponses = db_1.default.prepare("SELECT * FROM responses").all();
        // 📅 Успешные отклики по дням
        const dayMap = {};
        allResponses.forEach((r) => {
            if (r.status !== "success")
                return;
            const day = new Date(r.created_at).toISOString().split("T")[0];
            dayMap[day] = (dayMap[day] || 0) + 1;
        });
        const byDay = Object.keys(dayMap)
            .sort()
            .map((d) => ({ date: d, success_count: dayMap[d] }));
        // Среднее за последнюю неделю
        const last7Days = byDay.slice(-7);
        const avgWeek = last7Days.reduce((sum, d) => sum + d.success_count, 0) /
            (last7Days.length || 1);
        // 🏢 Топ компаний
        const companyMap = {};
        allResponses.forEach((r) => {
            if (r.status !== "success")
                return;
            const company = r.company || "Неизвестно";
            companyMap[company] = (companyMap[company] || 0) + 1;
        });
        const topCompanies = Object.entries(companyMap)
            .map(([company, success_count]) => ({ company, success_count }))
            .sort((a, b) => b.success_count - a.success_count)
            .slice(0, 5);
        res.json({ byDay, avgWeek, topCompanies });
    }
    catch (err) {
        console.error("❌ Ошибка получения аналитики из БД:", err);
        res.status(500).json({ message: "Ошибка получения аналитики" });
    }
});
let botStatus = "idle";
app.get("/run-bot", async (req, res) => {
    if (isBotRunning) {
        return res.status(409).json({ status: "already_running" });
    }
    botStatus = "running";
    res.json({ status: "started" });
    setImmediate(async () => {
        await autoRespond();
        botStatus = "done";
    });
});
app.get("/bot-status", (req, res) => {
    res.json({ status: botStatus });
});
// =====================================================
// 🚀 Старт сервера
// =====================================================
app.listen(port, () => {
    console.log(`🚀 Сервер запущен: http://localhost:${port}`);
});
