import { json } from "@sveltejs/kit";
import { entries } from "#lib/search/index.ts";

export const prerender = true;

export const GET = () => json(entries);
