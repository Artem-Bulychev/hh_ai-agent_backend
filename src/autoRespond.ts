import axios from "axios";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const RESUME_ID = process.env.HH_RESUME_ID!;
let ACCESS_TOKEN = process.env.HH_ACCESS_TOKEN!;
const LOGS_FILE = path.join(process.cwd(), "logs.json");

let logs: any[] = [];
try {
    logs = JSON.parse(fs.readFileSync(LOGS_FILE, "utf8"));
} catch {}

async function autoRespond() {
    console.log("🤖 Автоотклик запущен...");
    const respondedVacancies = new Set<string>();
    const RESPONSE_INTERVAL = 15000;
    const MAX_RESPONSES = 20;
    let count = 0;

    for (let page = 0; page < 3; page++) {
        if (count >= MAX_RESPONSES) break;

        const res = await axios.get("https://api.hh.ru/vacancies", {
            params: { text: "frontend", per_page: 100, page },
            headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "User-Agent": "hh-agent-demo/1.0" },
        });

        for (const vac of res.data.items || []) {
            if (count >= MAX_RESPONSES) break;
            if (!vac.schedule || vac.schedule.id !== "remote") continue;

            const id = vac.id.toString();
            if (respondedVacancies.has(id)) continue;

            try {
                const params = new URLSearchParams();
                params.append("vacancy_id", id);
                params.append("resume_id", RESUME_ID);
                params.append("message", "Здравствуйте! Меня заинтересовала ваша вакансия.");

                await axios.post("https://api.hh.ru/negotiations", params.toString(), {
                    headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, "Content-Type": "application/x-www-form-urlencoded" },
                });

                logs.push({ id, timestamp: new Date().toISOString(), status: "success" });
                respondedVacancies.add(id);
                count++;
            } catch (err: any) {
                logs.push({ id, timestamp: new Date().toISOString(), status: "fail", error: err.message });
            }

            fs.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2));
            await new Promise((r) => setTimeout(r, RESPONSE_INTERVAL));
        }
    }

    console.log(`✅ Автоотклик завершён (${count} откликов)`);
    process.exit(0);
}

autoRespond().catch((err) => {
    console.error("❌ Ошибка в автоотклике:", err);
    process.exit(1);
});
