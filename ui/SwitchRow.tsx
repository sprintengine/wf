import { useId, type ReactNode } from "react";
import { Row } from "./Rows";
import { switchStyles } from "./Switch";

export interface SwitchRowProps {
  title: ReactNode;
  /** A line under it, only where it says what the title cannot. */
  detail?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * A row of a soft card that is itself the switch, so a thumb can land anywhere
 * on it: the words on the left, the kit's switch drawn on the right. It stands
 * in `<Rows as="div">`. In a sheet of settings, where a row holds one control
 * of several kinds, it is a `SettingRow` with a `Switch` in it.
 */
export function SwitchRow({
  title,
  detail,
  checked,
  onChange,
  disabled,
  id,
  className,
}: SwitchRowProps) {
  const words = useId();
  const styles = switchStyles();
  return (
    <Row
      role="switch"
      id={id}
      aria-checked={checked}
      aria-labelledby={`${words}-title`}
      aria-describedby={detail ? `${words}-detail` : undefined}
      disabled={disabled}
      className={["group/switch", className].filter(Boolean).join(" ")}
      onClick={() => onChange(!checked)}
      title={<span id={`${words}-title`}>{title}</span>}
      detail={detail && <span id={`${words}-detail`}>{detail}</span>}
      end={
        <span className={styles.drawn()} aria-hidden="true">
          <span className={styles.thumb()} />
        </span>
      }
    />
  );
}
