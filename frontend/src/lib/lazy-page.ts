import type { ComponentType } from 'react';

const RELOAD_FLAG = 'cc:chunk-reload';

/**
 * Rota carregada sob demanda (`lazy` do React Router). Se o chunk sumiu do
 * servidor (deploy novo com esta aba ainda na versão antiga), recarrega a
 * página uma vez para pegar o index.html novo.
 */
export function lazyPage(load: () => Promise<ComponentType>) {
  return async () => {
    try {
      const Component = await load();
      sessionStorage.removeItem(RELOAD_FLAG);
      return { Component };
    } catch (e) {
      if (!sessionStorage.getItem(RELOAD_FLAG)) {
        sessionStorage.setItem(RELOAD_FLAG, '1');
        window.location.reload();
        return new Promise<never>(() => {}); // a página vai recarregar
      }
      throw e;
    }
  };
}
