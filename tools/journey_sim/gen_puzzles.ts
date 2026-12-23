// Prints every puzzle as JSON for puzzles.py: node --no-warnings tools/journey_sim/gen_puzzles.ts
import { PUZZLES, puzzleBoard } from '../../app/src/journey/puzzles.ts';

console.log(JSON.stringify(PUZZLES.map((p) => ({ id: p.id, name: p.en, stars: p.stars, lp: p.lp, board: puzzleBoard(p), line: p.line.join(' ') }))));
