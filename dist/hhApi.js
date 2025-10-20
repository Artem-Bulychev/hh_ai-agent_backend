"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchVacancies = searchVacancies;
const axios_1 = __importDefault(require("axios"));
const BASE_URL = process.env.HH_API_URL || "https://api.hh.ru";
// Поиск вакансий
async function searchVacancies(query, area = 1) {
    const res = await axios_1.default.get(`${BASE_URL}/vacancies`, {
        params: { text: query, area }
    });
    return res.data.items;
}
