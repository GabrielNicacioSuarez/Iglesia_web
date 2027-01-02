export const MAX: number;
export function inspect(file: Buffer): { type: string; ext: string; error?: never } | { error: string; type?: never; ext?: never };
declare const handler: { fetch(request: Request): Promise<Response> };
export default handler;
