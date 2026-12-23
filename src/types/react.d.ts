/**
 * تعريفات مختصرة لواجهة React المستخدمة في المشروع، ليعمل فحص الأنواع دون حزم إضافية.
 * عند تثبيت @types/react احذفي هذا الملف.
 */
declare module 'react' {
  export type ReactNode = any;
  export type Dispatch<T> = (v: T | ((p: T) => T)) => void;
  export type FC<P = {}> = (p: P) => any;
  export type CSSProperties = Record<string, any>;
  export interface RefObject<T> { current: T }
  export function useState<T>(i: T | (() => T)): [T, Dispatch<T>];
  export function useState<T = undefined>(): [T | undefined, Dispatch<T | undefined>];
  export function useEffect(f: () => void | (() => void), d?: readonly unknown[]): void;
  export function useLayoutEffect(f: () => void | (() => void), d?: readonly unknown[]): void;
  export function useMemo<T>(f: () => T, d: readonly unknown[]): T;
  export function useCallback<T extends Function>(f: T, d: readonly unknown[]): T;
  export function useRef<T>(i: T): RefObject<T>;
  export function useRef<T>(i: T | null): RefObject<T | null>;
  export function useId(): string;
  export function useSyncExternalStore<T>(s: (cb: () => void) => () => void, g: () => T): T;
  export class Component<P = {}, S = {}> { constructor(p: P); props: P & { children?: any }; state: S; setState(s: Partial<S>): void; render(): any }
  export const Fragment: any;
}
declare module 'react/jsx-runtime' {
  export const jsx: any; export const jsxs: any; export const Fragment: any;
  export namespace JSX {
    type Element = any; type ElementType = any;
    interface ElementChildrenAttribute { children: {} }
    interface IntrinsicAttributes { key?: any }
    interface IntrinsicElements { [tag: string]: any }
  }
}
declare module 'react-dom/client' { export function createRoot(e: Element): { render(n: any): void } }
declare module 'react-icons/lu';
declare const __ARTIFACT__: boolean;
declare const __OWNER__: { first: string; full: string; bio: string; slogan: string; palette: string; decks: string[]; seed: [string, string, Record<string, any>][] };
