import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { AppButton } from "@/components/common/AppButton";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ModeBadge } from "../BotDetails";

const matches = (value, search, keywords = []) => (keywords.join(" ").toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0);

/** Portfolio list filter: keeps portfolios that contain every selected bot (FR-4). */
export function PortfolioBotFilter({ options, value, onChange, showOwner = false }) {
  const [open, setOpen] = useState(false);
  const toggle = (id) => onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  const summary = !value.length
    ? "All bots"
    : value.length === 1 ? options.find((option) => option.id === value[0])?.name : `${value.length} bots`;

  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">Contains bots</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-8 w-48 items-center justify-between gap-2 rounded-md border border-border bg-background px-3 text-left text-[12px]"
            aria-label={`Filter portfolios by bots: ${summary}`}
          >
            <span className="truncate">{summary}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0 opacity-60" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[340px] gap-0 p-0">
          <Command filter={matches}>
            <CommandInput placeholder="Bot name, ID or pair" aria-label="Search bots in portfolios" className="text-[12px]" />
            <CommandList>
              <CommandEmpty className="text-[12px] text-muted-foreground">No portfolio contains such a bot.</CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={option.id}
                    value={option.id}
                    keywords={[option.name, option.id, option.pair, option.owner]}
                    data-checked={value.includes(option.id)}
                    onSelect={() => toggle(option.id)}
                    className="text-[12px]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{option.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {[option.pair, showOwner && option.owner, option.deleted && "Deleted"].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <ModeBadge mode={option.mode} />
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
            <div className="flex items-center justify-between gap-2 border-t border-border px-2 py-1.5 text-[11px] text-muted-foreground">
              <span>{value.length > 1 ? "Portfolios with all selected bots" : "Select one or more bots"}</span>
              <AppButton size="xs" variant="ghost" disabled={!value.length} onClick={() => onChange([])}>Clear</AppButton>
            </div>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
