import axios from "axios";

const BASE_URL = process.env.HH_API_URL || "https://api.hh.ru";

// Поиск вакансий
export async function searchVacancies(query: string, area = 1) {
    const res = await axios.get(`${BASE_URL}/vacancies`, {
        params: { text: query, area }
    });
    return res.data.items;
}
