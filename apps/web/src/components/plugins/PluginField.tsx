import type { ReactNode } from "react";
import { PluginHelpPopover } from "./PluginHelpPopover";

interface PluginFieldProps {
  label: string;
  children: ReactNode;
  help?: string;
  className?: string;
}

export function PluginField({ label, children, help, className = "" }: PluginFieldProps) {
  return (
    <label className={`plugin-form-field ${className}`}>
      <span className="plugin-field-label">
        {label}
        {help ? <PluginHelpPopover title={label}>{help}</PluginHelpPopover> : null}
      </span>
      {children}
    </label>
  );
}
