"use client";
import { useState, useEffect, useCallback } from "react";
import { Search, X } from "lucide-react";
import { useDebounce } from "use-debounce";
import { cn } from "@/lib/utils";

interface SearchBarProps {
  placeholder?: string;
  onChange:     (value: string) => void;
  className?:   string;
  initialValue?: string;
}

export function SearchBar({ placeholder = "Search questions…", onChange, className, initialValue = "" }: SearchBarProps) {
  const [value, setValue] = useState(initialValue);
  const [debounced]       = useDebounce(value, 300);

  useEffect(() => {
    onChange(debounced);
  }, [debounced, onChange]);

  const clear = useCallback(() => {
    setValue("");
  }, []);

  return (
    <div className={cn("relative flex items-center", className)}>
      <Search className="absolute left-3 h-4 w-4 text-muted-foreground pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 pl-9 pr-9 rounded-md border border-border bg-card text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      />
      {value && (
        <button
          onClick={clear}
          className="absolute right-3 text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Clear search"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
