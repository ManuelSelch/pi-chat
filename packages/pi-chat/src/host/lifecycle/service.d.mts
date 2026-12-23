export interface LaunchConfig { home: string; cwd: string; port: number; nodePath: string; prebuilt?: boolean }
export interface Running { pid: number; id: string }
export interface Operation { id: string; phase: string; message: string }
export function stateDirectory(): string;
export function readConfig(directory: string): LaunchConfig | undefined;
export function readRunning(directory: string): Running | undefined;
export function readOperation(directory: string): Operation | undefined;
export function probePort(port: number): Promise<"free" | "pi-chat" | "other">;
export function discover(directory: string): Promise<(LaunchConfig & Running) | undefined>;
export function requestOperation(directory: string, action: "start" | "stop" | "restart" | "replace", config: LaunchConfig, npmCli: string): Promise<string>;
export function runOperation(job: { directory: string; id: string; action: "start" | "stop" | "restart" | "replace"; config: LaunchConfig; npmCli: string }): Promise<void>;
