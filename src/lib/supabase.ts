import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder";

type SupabaseLockFn = <T>(
	name: string,
	acquireTimeout: number,
	fn: () => Promise<T>
) => Promise<T>;

// Supabase Auth uses `navigator.locks` when available to coordinate session
// storage across tabs. In dev (notably React Strict Mode), overlapping auth
// operations can cause a lock timeout and a recovery path that uses `{ steal: true }`,
// which may surface as an unhandled AbortError in the app.
//
// This in-process lock serializes auth operations within the current tab and
// avoids the browser LockManager entirely.
const inProcessLock: SupabaseLockFn = (() => {
	const queues = new Map<string, { tail: Promise<void> }>();

	const getQueue = (name: string) => {
		let q = queues.get(name);
		if (!q) {
			q = { tail: Promise.resolve() };
			queues.set(name, q);
		}
		return q;
	};

	return async <T,>(name: string, _acquireTimeout: number, fn: () => Promise<T>) => {
		const q = getQueue(name);
		const prev = q.tail;
		let release!: () => void;
		q.tail = new Promise<void>((resolve) => {
			release = resolve;
		});

		await prev;
		try {
			return await fn();
		} finally {
			release();
		}
	};
})();

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
	auth: {
		lock: inProcessLock,
	},
});
