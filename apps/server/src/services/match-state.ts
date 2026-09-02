import { prisma } from "../lib/prisma";

// Satu fungsi ini jadi "sumber kebenaran" state match — dipakai REST endpoint
// maupun broadcast socket, biar keduanya selalu konsisten.
export async function getMatchState(matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      redAthlete: true,
      blueAthlete: true,
      ruleSet: true,
      rounds: { orderBy: { number: "asc" } },
    },
  });

  if (!match) return null;

  const scoreEvents = await prisma.scoreEvent.findMany({
    where: { matchId, isVoided: false },
    orderBy: { createdAt: "asc" },
  });

  const fouls = await prisma.foul.findMany({
    where: { matchId, isVoided: false },
    orderBy: { createdAt: "asc" },
  });

  const totals = { RED: 0, BLUE: 0 };
  for (const ev of scoreEvents) {
    totals[ev.corner] += ev.points;
  }

  return { match, scoreEvents, fouls, totals };
}
