import { createContext, useContext } from "react";

export const NestedSurfaceContext = createContext(false);

export function useIsNestedSurface(): boolean {
  return useContext(NestedSurfaceContext);
}
