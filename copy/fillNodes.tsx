import { Fragment, type ReactNode } from "react";
import type { Gaps } from "./fill";

/** As `say`, for a sentence with a link, bold words or a mark in it. */
export function fill<const T extends string>(
  text: T,
  values: Record<Gaps<T>, ReactNode>,
): ReactNode {
  return text
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((part, i) => (
      <Fragment key={i}>
        {/^\{\w+\}$/.test(part)
          ? (values as Record<string, ReactNode>)[part.slice(1, -1)]
          : part}
      </Fragment>
    ));
}
