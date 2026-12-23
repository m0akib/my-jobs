/** Only the extension APIs this project uses. Firefox provides the same `chrome` object. */
interface ExtensionEvent<F extends (...args: never[]) => unknown> { addListener(listener: F): void }
declare const chrome: {
  storage: {
    local: {
      clear(): Promise<void>;
      get(keys: string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    onChanged: ExtensionEvent<(changes: Record<string, { newValue?: unknown }>, area: string) => void>;
  };
  runtime: {
    getURL(path: string): string;
    openOptionsPage(): Promise<void>;
    sendMessage(message: unknown): Promise<unknown>;
    onInstalled: ExtensionEvent<(details: { reason: string }) => void>;
    onStartup: ExtensionEvent<() => void>;
    onMessage: ExtensionEvent<(message: unknown, sender: unknown, reply: (response: unknown) => void) => boolean | void>;
  };
  tabs: {
    create(options: { url: string }): Promise<unknown>;
    query(query: { active?: boolean; currentWindow?: boolean }): Promise<{ id?: number }[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
  action: {
    setBadgeText(details: { text: string }): Promise<void>;
    setBadgeBackgroundColor(details: { color: string }): Promise<void>;
  };
  alarms: {
    get(name: string): Promise<unknown>;
    create(name: string, options: { periodInMinutes: number }): Promise<void> | void;
    onAlarm: ExtensionEvent<() => void>;
  };
  notifications: {
    create(id: string, options: { type: 'basic'; iconUrl: string; title: string; message: string }): Promise<string>;
    onClicked: ExtensionEvent<(id: string) => void>;
  };
};
