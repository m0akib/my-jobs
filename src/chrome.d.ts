/** Only the extension APIs this project uses. Firefox provides the same `chrome` object. */
interface ExtensionEvent<F extends (...args: never[]) => unknown> { addListener(listener: F): void }
declare const chrome: {
  storage: {
    local: {
      get(keys: string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    onChanged: ExtensionEvent<(changes: Record<string, { newValue?: unknown }>, area: string) => void>;
  };
  runtime: {
    openOptionsPage(): Promise<void>;
    sendMessage(message: unknown): Promise<unknown>;
    onInstalled: ExtensionEvent<(details: { reason: string }) => void>;
    onMessage: ExtensionEvent<(message: unknown, sender: unknown, reply: (response: unknown) => void) => boolean | void>;
  };
  tabs: {
    query(query: { active: boolean; currentWindow: boolean }): Promise<{ id?: number }[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
};
