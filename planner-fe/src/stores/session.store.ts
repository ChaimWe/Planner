import { makeAutoObservable, runInAction } from 'mobx';
import { api, whenSignedOut } from '../services/api';
import { ApiError } from '../services/errors';
import { stopRealtime } from '../services/realtime';
import type { Me, Role, Visitor } from '../types/types';
import { dataStore } from './data.store';

type Status = 'loading' | 'signedOut' | 'visitor' | 'ready' | 'error';
/** Other tabs of this browser hear about every sign-in and sign-out (iron rule 30). */
const tabs = new BroadcastChannel('planner-session');

/** What this browser remembers for a person. The theme belongs to nobody and stays. */
const forget = () => {
  try {
    sessionStorage.clear();
    for (const k of Object.keys(localStorage))
      if (k.startsWith('planner-') && k !== 'planner-theme') localStorage.removeItem(k);
  } catch {
    /* storage may be blocked */
  }
};

class SessionStore {
  status: Status = 'loading';
  me: Me | null = null;
  visitor: Visitor | null = null;
  constructor() {
    makeAutoObservable(this);
    whenSignedOut(() => {
      if (this.status === 'ready' || this.status === 'visitor') this.leave();
    });
    tabs.onmessage = () => this.leave(false);
    // A page brought back by the "back" button must not show what it held before.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload();
    });
  }
  async load() {
    try {
      const data = await api.get<Me | Visitor>('/me');
      runInAction(() => {
        if (data.visitor) {
          this.visitor = data;
          this.me = null;
          this.status = 'visitor';
        } else {
          this.me = data;
          this.visitor = null;
          this.status = 'ready';
        }
      });
    } catch (e) {
      // The session ended while the site was closed: the next person must not find the choices of this one.
      if (e instanceof ApiError && e.status === 401) forget();
      runInAction(() => {
        this.me = null;
        this.visitor = null;
        this.status = e instanceof ApiError && e.status === 401 ? 'signedOut' : 'error';
      });
    }
  }
  async signIn(username: string) {
    await api.post('/auth/local', { username });
    this.leave();
  }
  /** Throws when the server did not confirm: then the person is still signed in, and the page says so. */
  async signOut() {
    await api.post('/auth/logout');
    this.leave();
  }
  async chooseRole(role: Role) {
    await api.put('/me/role', { role });
    this.leave();
  }
  /** A full page load: nothing of the previous person is left in the memory of the page. */
  leave(tell = true) {
    if (tell) tabs.postMessage('changed');
    stopRealtime();
    dataStore.clear();
    this.me = null;
    this.visitor = null;
    this.status = 'loading';
    forget();
    location.replace('/');
  }
}
export const session = new SessionStore();
