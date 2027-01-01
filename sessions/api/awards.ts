/** Picks the winners of each month and year, once, when it is due. */
import { newId } from "../../market/api/src/ids.js";
import { duePeriods, spanOf } from "../shared/awards.js";
import { BOARDS, BOARD_MAX } from "../shared/types.js";
import type { SessionsRepo } from "./repo.js";

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

export async function settleAwards(
  repo: Pick<SessionsRepo, "settled" | "settle" | "board">,
  now: Date,
  first?: string,
): Promise<void> {
  const settled = new Set(await repo.settled());
  for (const period of duePeriods(dublinDay.format(now), first)) {
    if (settled.has(period)) continue;
    const { from, before } = spanOf(period);
    const boards = await Promise.all(
      BOARDS.map(async (board) =>
        (await repo.board(board, from, BOARD_MAX, "", before))
          .filter(({ place }) => place === 1)
          .map(({ userId, value }) => ({ id: newId(), userId, board, value })),
      ),
    );
    await repo.settle(period, boards.flat(), now);
  }
}
