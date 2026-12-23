# seed-judge

The judge (workshop-loop, document 8). A program, no model: it reads the locked tests and the frozen lens from `workshop-loop`, runs the one on the other, and puts the result back there.

- Copied from `workshop-loop/mvp/bucle/juez`, commit 32751a04. Changing it there changes nothing here until it is copied.
- `LLAVE`, the key, is a secret of this repository. Only Oscar has it.
- No Claude that builds a lens may be given this repository, and Guillem is not invited to it.
- **Llave** shows the line that lets the judge into `workshop-loop`. **Juez** judges. **Probar** tries the judge on made-up cases with a made-up key.
- Juez runs only by hand until a round is open; then the `schedule` line in `juez.yml` is switched on.
