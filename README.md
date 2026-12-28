# seed-judge

The judge is a program, no model. It reads locked tests from a private repository, runs them in a closed box on a frozen piece of software, and puts the result back in that private repository.

This repository can be read by anyone, so it holds the program and nothing else: no tests, no results, no software under test, no keys. What it does and why is written in the private repository.

- On the screen the judge prints one word: `sigue`, `papel` or `fallo` with a short reason.
- While `control/STOP` exists in the private repository, nothing is judged and nothing is written: **Juez** looks again every five minutes, **Papeles** closes and prints `parado`.
- The keys are secrets of this repository. **Never replace `LLAVE`**: nothing locked before could be opened again.
- Issues, forks and pull requests from outside are not looked at.
- Workflows: **Juez** judges and keeps itself going, **Papeles** lets a model write the next request in the same closed box, without the keys, **Ficha** and **Llave** check the two keys, **Probar** tries the program on made-up cases with a made-up key.
