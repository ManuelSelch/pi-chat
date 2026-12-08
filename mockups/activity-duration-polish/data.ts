export type View = "tools" | "time" | "messages";
export type Range = "today" | "7d" | "30d" | "all";
export const projects = ["pi-chat", "pi-server", "Quick Chats"];
export const tools = ["read", "bash", "edit", "codemode"];
export const colors = ["#8b9baf", "#7bbda4", "#bc9acb", "#d9a16d"];
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
export const count = (value: number) => value.toLocaleString("en-US");
export function duration(minutes: number) {
  const rounded = Math.round(minutes);
  return rounded >= 60 ? `${Math.floor(rounded / 60)}h ${rounded % 60}m` : `${rounded}m`;
}
export interface Bucket {
  label: string;
  projects: { calls: number[]; failures: number[]; agent: number; tool: number; human: number; assistant: number }[];
}
export function makeData(range: Range, refresh: number): Bucket[] {
  const length = {today: 24, "7d": 7, "30d": 30, all: 12}[range];
  return Array.from({length}, (_, i) => ({
    label: range === "today" ? `${String(i).padStart(2, "0")}:00`
      : range === "7d" ? ["Wed", "Thu", "Fri", "Sat", "Sun", "Mon", "Tue"][i]
      : range === "all" ? ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i]
      : `${i < 23 ? "Nov" : "Dec"} ${i < 23 ? i + 8 : i - 22}`,
    projects: projects.map((_, p) => {
      const active = range !== "today" || (i >= 8 && i <= 16);
      const scale = range === "all" ? 14 : 1;
      const base = active ? (8 + ((i * 13 + p * 7) % 29) + (i === length - 1 ? refresh * 2 : 0)) * scale : 0;
      const calls = tools.map((_, t) => Math.round(base * [1.8, 1, .6, .35][t] * (1 - p * .22)));
      const failures = calls.map((n, t) => Math.floor(n * [0, .08, .02, .04][t]));
      return { calls, failures, agent: base * 2.8, tool: base * 1.15,
        human: Math.round(base * .22), assistant: Math.round(base * .85) };
    }),
  }));
}
