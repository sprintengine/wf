# The watch app

wingfoil.ie on a Garmin watch: the spots near you ranked by their stars, each
spot's hours, and a glance with the best spot near you. An hour shows its stars,
its wind, its waves, its weather and which way the tide is going.

The forecast comes from `/api/watch` ([`mcp/api/watch.ts`](../mcp/api/watch.ts)),
through the phone. The watch rounds its place to about a kilometre before it
sends it, and keeps the last answer for when the phone is away.
If the watch has no fix from the last hour, it gives the GPS 15 seconds, then uses
the last place and says so.

## Building it

You need Java, Garmin's Connect IQ SDK, and the files of each watch, which
Garmin's SDK Manager downloads once you have signed in.

```sh
cd garmin
monkeyc -f monkey.jungle -d instinct3amoled50mm -o bin/wingfoil.prg \
  -y ~/.garmin/developer_key.der -w -l 3
```

The key is your own (`openssl genrsa 4096`, then `openssl pkcs8 -topk8
-outform DER -nocrypt`). Keep it safe and never commit it: Garmin's store only
takes an update that is signed with the key of the first release.

To try it, start the simulator and run
`monkeydo bin/wingfoil.prg instinct3amoled50mm`. To put it on a watch, copy the
`.prg` file to `GARMIN/Apps` over USB.
