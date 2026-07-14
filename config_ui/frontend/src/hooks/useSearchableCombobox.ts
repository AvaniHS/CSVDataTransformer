import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { filterComboboxOptions } from "@/lib/combobox";
import type { ComboboxOption } from "@/lib/combobox";

type UseSearchableComboboxOptions = {
  options: ComboboxOption[];
  value: string | null;
  onValueChange: (value: string) => void;
  disabled?: boolean;
};

export function useSearchableCombobox({
  options,
  value,
  onValueChange,
  disabled = false,
}: UseSearchableComboboxOptions) {
  const listboxId = useId();
  const inputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(
    () => filterComboboxOptions(options, query),
    [options, query],
  );

  const enabledFilteredOptions = useMemo(
    () => filteredOptions.filter((option) => !option.disabled),
    [filteredOptions],
  );

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setHighlightedIndex(0);
  }, []);

  const selectOption = useCallback(
    (option: ComboboxOption) => {
      if (option.disabled) {
        return;
      }
      onValueChange(option.value);
      close();
    },
    [close, onValueChange],
  );

  const openList = useCallback(() => {
    if (disabled) {
      return;
    }
    setOpen(true);
    setHighlightedIndex(0);
  }, [disabled]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [close, open]);

  useEffect(() => {
    if (highlightedIndex >= enabledFilteredOptions.length) {
      setHighlightedIndex(
        enabledFilteredOptions.length > 0 ? enabledFilteredOptions.length - 1 : 0,
      );
    }
  }, [enabledFilteredOptions.length, highlightedIndex]);

  const moveHighlight = useCallback(
    (direction: 1 | -1) => {
      if (enabledFilteredOptions.length === 0) {
        return;
      }
      setHighlightedIndex((current) => {
        const next = current + direction;
        if (next < 0) {
          return enabledFilteredOptions.length - 1;
        }
        if (next >= enabledFilteredOptions.length) {
          return 0;
        }
        return next;
      });
    },
    [enabledFilteredOptions.length],
  );

  const onInputChange = useCallback(
    (nextQuery: string) => {
      setQuery(nextQuery);
      setOpen(true);
      setHighlightedIndex(0);
    },
    [],
  );

  const onInputKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          if (!open) {
            openList();
            return;
          }
          moveHighlight(1);
          break;
        case "ArrowUp":
          event.preventDefault();
          if (!open) {
            openList();
            return;
          }
          moveHighlight(-1);
          break;
        case "Enter":
          if (open && enabledFilteredOptions[highlightedIndex]) {
            event.preventDefault();
            selectOption(enabledFilteredOptions[highlightedIndex]);
          }
          break;
        case "Escape":
          event.preventDefault();
          close();
          break;
        case "Tab":
          close();
          break;
        default:
          break;
      }
    },
    [
      close,
      enabledFilteredOptions,
      highlightedIndex,
      moveHighlight,
      open,
      openList,
      selectOption,
    ],
  );

  const inputValue = open ? query : (selectedOption?.label ?? "");

  return {
    containerRef,
    listboxId,
    inputId,
    open,
    openList,
    close,
    inputValue,
    onInputChange,
    onInputKeyDown,
    filteredOptions,
    enabledFilteredOptions,
    highlightedIndex,
    selectOption,
    selectedOption,
    disabled,
    setHighlightedIndex,
  };
}
