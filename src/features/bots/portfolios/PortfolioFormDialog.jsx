import React, { useState } from "react";
import { AppButton } from "@/components/common/AppButton";
import { AppDialog } from "@/components/common/AppDialog";
import { AppInput } from "@/components/common/AppInput";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cx } from "@/constants/ui";
import { MODE_LABEL, PORTFOLIO_LIMITS } from "./portfolioModel";

function FieldError({ id, children }) {
  return children ? <p id={id} role="alert" className="text-[11px] text-red-400">{children}</p> : null;
}

/** Mode is a choice of two with no default; locked after creation (BR-2). */
function ModeChoice({ value, onChange, disabled, error }) {
  return (
    <div className="space-y-1">
      <Label>Mode</Label>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Portfolio mode" aria-describedby={error ? "portfolio-mode-error" : undefined}>
        {["Live", "Dryrun"].map((mode) => {
          const active = value === mode;
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(mode)}
              className={cx(
                "rounded-md border px-3 py-2 text-left text-[12px] transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                active ? "border-violet-500/50 bg-violet-500/15 text-violet-100" : "border-border text-muted-foreground hover:text-foreground",
                error && !value && "border-red-500/60",
              )}
            >
              <div className="font-medium">{MODE_LABEL[mode]}</div>
              <div className="mt-0.5 text-[11px] opacity-80">{mode === "Live" ? "Bots trading on exchange accounts" : "Bots trading a virtual wallet"}</div>
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">Can’t be changed later. Only bots in this mode can be added.</p>
      <FieldError id="portfolio-mode-error">{error}</FieldError>
    </div>
  );
}

export function PortfolioForm({ portfolio = null, presetMode = "", submitLabel, onSubmit, onCancel }) {
  const editing = Boolean(portfolio);
  const [name, setName] = useState(portfolio?.name || "");
  const [description, setDescription] = useState(portfolio?.description || "");
  const [mode, setMode] = useState(portfolio?.mode || presetMode || "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");

  const submit = (event) => {
    event.preventDefault();
    const result = onSubmit({ name, description, mode });
    if (result?.errors) setErrors(result.errors);
    else if (result?.error) setFormError(result.error);
  };

  return (
    <form className="space-y-4 text-[12px]" onSubmit={submit} noValidate>
      <div className="space-y-1">
        <AppInput
          label="Name"
          value={name}
          onChange={(event) => { setName(event.target.value); setErrors((prev) => ({ ...prev, name: undefined })); }}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "portfolio-name-error" : undefined}
          className={errors.name ? "border-red-500" : ""}
          autoFocus
        />
        <div className="flex justify-between gap-2">
          <FieldError id="portfolio-name-error">{errors.name}</FieldError>
          <span className={cx("ml-auto text-[10px] tabular-nums", name.trim().length > PORTFOLIO_LIMITS.nameMax ? "text-red-400" : "text-muted-foreground")}>{name.trim().length}/{PORTFOLIO_LIMITS.nameMax}</span>
        </div>
      </div>
      <ModeChoice value={mode} onChange={(value) => { setMode(value); setErrors((prev) => ({ ...prev, mode: undefined })); }} disabled={editing} error={errors.mode} />
      <div className="space-y-1">
        <Label htmlFor="portfolio-description">Description · optional</Label>
        <Textarea
          id="portfolio-description"
          value={description}
          onChange={(event) => { setDescription(event.target.value); setErrors((prev) => ({ ...prev, description: undefined })); }}
          aria-invalid={Boolean(errors.description)}
          className={errors.description ? "border-red-500" : ""}
        />
        <div className="flex justify-between gap-2">
          <FieldError id="portfolio-description-error">{errors.description}</FieldError>
          <span className={cx("ml-auto text-[10px] tabular-nums", description.trim().length > PORTFOLIO_LIMITS.descriptionMax ? "text-red-400" : "text-muted-foreground")}>{description.trim().length}/{PORTFOLIO_LIMITS.descriptionMax}</span>
        </div>
      </div>
      {formError ? <p role="alert" className="text-red-400">{formError}</p> : null}
      <div className="flex justify-end gap-2">
        <AppButton type="button" onClick={onCancel}>Cancel</AppButton>
        <AppButton type="submit" variant="default">{submitLabel || (editing ? "Save changes" : "Create portfolio")}</AppButton>
      </div>
    </form>
  );
}

export function PortfolioFormDialog({ portfolio, presetMode, onClose, onSubmit }) {
  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={portfolio ? "Edit portfolio" : "Create portfolio"}
      description={portfolio ? `${MODE_LABEL[portfolio.mode]} · mode can’t be changed` : "A named group of bots with combined statistics."}
      className="max-w-[520px]"
    >
      <PortfolioForm portfolio={portfolio} presetMode={presetMode} onSubmit={onSubmit} onCancel={onClose} />
    </AppDialog>
  );
}

export function DeletePortfolioDialog({ portfolio, onClose, onConfirm }) {
  return (
    <AppDialog open onOpenChange={(open) => !open && onClose()} title={`Delete portfolio “${portfolio.name}”?`} className="max-w-[460px]">
      <div className="space-y-4 text-[12px]">
        <p>The bots stay as they are. This can’t be undone.</p>
        <div className="flex justify-end gap-2">
          <AppButton onClick={onClose}>Cancel</AppButton>
          <AppButton variant="destructive" onClick={onConfirm}>Delete portfolio</AppButton>
        </div>
      </div>
    </AppDialog>
  );
}
