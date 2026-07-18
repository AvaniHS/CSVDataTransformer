import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import type { SessionFilesDrawerMode } from "@/features/upload/SessionFilesDrawer";
import type { ManageFilesTab } from "@/features/upload/SessionFilesManageContent";

type SessionFilesUiContextValue = {
  drawerMode: SessionFilesDrawerMode | null;
  manageTab: ManageFilesTab;
  setManageTab: (tab: ManageFilesTab) => void;
  returnFocusRef: RefObject<HTMLElement | null>;
  /** Open Manage drawer on the given tab. Optional focus restore target. */
  openManageFiles: (
    tab?: ManageFilesTab,
    returnFocus?: HTMLElement | null,
  ) => void;
  openPreview: (returnFocus?: HTMLElement | null) => void;
  closeDrawer: () => void;
};

const SessionFilesUiContext =
  createContext<SessionFilesUiContextValue | null>(null);

export function SessionFilesUiProvider({ children }: { children: ReactNode }) {
  const [drawerMode, setDrawerMode] = useState<SessionFilesDrawerMode | null>(
    null,
  );
  const [manageTab, setManageTab] = useState<ManageFilesTab>("sources");
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const openManageFiles = useCallback(
    (tab: ManageFilesTab = "sources", returnFocus?: HTMLElement | null) => {
      setManageTab(tab);
      if (returnFocus !== undefined) {
        returnFocusRef.current = returnFocus;
      }
      setDrawerMode("manage");
    },
    [],
  );

  const openPreview = useCallback((returnFocus?: HTMLElement | null) => {
    if (returnFocus !== undefined) {
      returnFocusRef.current = returnFocus;
    }
    setDrawerMode("preview");
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerMode(null);
  }, []);

  const value = useMemo(
    () => ({
      drawerMode,
      manageTab,
      setManageTab,
      returnFocusRef,
      openManageFiles,
      openPreview,
      closeDrawer,
    }),
    [
      drawerMode,
      manageTab,
      openManageFiles,
      openPreview,
      closeDrawer,
    ],
  );

  return (
    <SessionFilesUiContext.Provider value={value}>
      {children}
    </SessionFilesUiContext.Provider>
  );
}

export function useSessionFilesUi(): SessionFilesUiContextValue {
  const context = useContext(SessionFilesUiContext);
  if (!context) {
    throw new Error(
      "useSessionFilesUi must be used within SessionFilesUiProvider",
    );
  }
  return context;
}
