import React, { createContext, useContext, useSyncExternalStore } from 'react';
import type { HomeController } from './services/home-controller';
const Context = createContext<HomeController | null>(null);
export const HomeProvider = Context.Provider;
export function useHome() {
  const controller = useContext(Context);
  if (!controller) throw new Error('HomeProvider missing');
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return { controller, state };
}
