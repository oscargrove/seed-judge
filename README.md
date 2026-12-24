# seed-judge

The judge (workshop-loop, document 8). A program, no model: it reads the locked tests and the frozen lens from `workshop-loop`, runs the one on the other, and puts the result back there.

## What it reads, in `workshop-loop/mvp/bucle/rondas/<round>/`

| File | What it is |
| --- | --- |
| `pruebas-a.enc`, `pruebas-b.enc` | the locked tests of checker A and checker B |
| `pruebas-a-final.enc`, `pruebas-b-final.enc` | those each checker keeps back for the last grow (required; opened only then) |
| `huella-a.txt`, `huella-b.txt` (and `-final`) | their fingerprints |
| `semilla.txt` | which seed was grown |
| `congelado-1.txt`, `-2`, `-3` | the freeze line of each grow. **This line is what makes it judge** |

It reads the grown lens at the exact place the freeze line names, and the results of earlier rounds.

## What it does, in order (`juez.mjs`)

1. Looks for a freeze line that has no result yet. If there is none, it stops.
2. Makes sure that the tests were put in before the seed and never changed, and that the seed and the grown lens are the ones named. If not, it does not judge, and says why.
3. Opens the tests with `LLAVE` (`caja.mjs`) and compares each with its fingerprint.
4. Runs each test on a fresh copy of the lens, in a closed box with no internet, no way to reach the key, and nothing left from the test before. An ordinary test runs twice and has to give the same both times. A test that a model answers runs five times and has to pass four, unless the checker asked for more. Tests of earlier rounds run again too.
5. Writes `resultado-<n>.md` in the same folder: what broke, what fails (one sentence each), which pieces are locked now, what it cost. The full detail goes beside it, locked.

6. **Saves as it goes.** Every 15 minutes it puts what it has done in `parte-<n>.enc`, locked and signed, in the round's folder. After four and a half hours it stops by itself and starts the next run, which carries on from there, so a judging can last days although GitHub stops any run after six hours. A half-way file that it did not sign, or that belongs to another version, other tests or another edition of this program, is not believed: it starts again. When the result is written, the half-way file goes.
7. **Waits for Claude.** If the plan's limit is reached, it tries again every 20 minutes, for three days at most. Only then is the test "could not be tested". One test may last an hour at most.

**What to test is not written here.** Each test is a command the checkers write, with the requirement it tries and the sentence to give when it fails. This program only runs them.

## How it opens the tests

`LLAVE` is the one key. From it the program works out an open padlock, `llave-publica.txt`, and puts it in the workshop. A checker snaps the padlock shut on its tests (`sellar.mjs`). Whoever has the padlock can close it and cannot open it; only `LLAVE` opens it. The fingerprint is another thing: it shows that a test was not changed, and nothing can be read back out of it.

## How a lens is tried with real Claude

A test marked `modelo` gets one door out of its box, and it leads only to Claude (`puerta.mjs` outside, `puente.mjs` inside). The lens runs in the same Claude Code as always, always the same version.

- The sign-in token (`FICHA_CLAUDE`, a secret of this repository, from the owner's own plan) is put on outside the box. The lens never sees it, and everything it sends goes on our account.
- Only messages to Claude pass. Files, web search, web addresses and outside tools are refused, because a test could leak out that way.
- Claude Code starts with no memory: a new, empty account on the machine for every test.
- The door counts the tokens. If Claude does not answer (no token, or no answer within three days of the plan's limit), the test is "could not be tested", never a failure.

## House rules

- Copied from `workshop-loop/mvp/bucle/juez`, commit 32751a04, plus the door to Claude (`puerta.mjs`, `puente.mjs` and their lines in `juez.mjs` and `probar.sh`), which was built here first. Changing it there changes nothing here until it is copied.
- `LLAVE`, the key, is a secret of this repository. Only the owner has it.
- This repository can be read by anyone, so it holds the program and nothing else: no test, no library, no seed. No Claude that builds a lens is given it.
- **Ficha** asks real Claude one question, to see that the token works. **Llave** shows the line that lets the judge into `workshop-loop`. **Juez** judges. **Probar** tries the judge on made-up cases with a made-up key.
- On the screen, which anyone can read, the judge prints one word: `nada`, `terminado`, `sigue` or `fallo` with a short reason.
- Juez runs only by hand until a round is open; then the `schedule` line in `juez.yml` is switched on.
