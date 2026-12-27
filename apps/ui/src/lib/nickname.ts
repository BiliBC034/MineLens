/** The name people last went by in a shared world, so that they do not have to type it again. */
const KEY = 'nickname';
export const nickname = () => localStorage.getItem(KEY) ?? '';
export const rememberNickname = (name: string) => localStorage.setItem(KEY, name.trim());
