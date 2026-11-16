/** Ambient declarations for the verbatim copy of the plugin's autonomy-notify.mjs (HOI-59 SF-3). */
export declare function ticketNotifKey(ticketId: number, state: string): string
export declare function createTicketNotifier(deps: any): { notifyTick: (rooms: Iterable<string>) => Promise<unknown> }
export declare function createPendingAnnouncer(deps: any): { retryTick: () => Promise<unknown> }
