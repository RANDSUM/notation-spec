#!/usr/bin/env python3
"""A starting point for an RDN conformance adapter, in Python.

    npx @randsum/notation-spec -- python3 adapter.py

The runner writes one JSON request per line; answer each with one JSON line.
Replace evaluate() with a call into your own roller: replay the request's die
values in place of its random number generator, in the order they are consumed
(seedRolls, rerollRolls, explodeRolls, compoundRolls, penetrateRolls, then
sequenceRolls), and return the final pool and total, or an error.

Claim tests add four optional fields (see the README): "random": true asks
for a roll from your own random source; "seed", beside it, is a seed for the
Seeded profile (roll from it, or ignore it); "seedSides" gives each seed
value's die size; and "draws" in your answer says how many values you drew. A notation
above the level you claim may be answered with an error: the runner reports
it as unsupported, not as a failure.

Report what your roller returned, field by field, and nothing it did not: no
total filled in or replaced (string faces have none, so send "total": null
only when your roller gives none), no default for a missing value. Answer
"error" only when your roller rejects the notation; let any other exception
end the adapter, and the runner fails that request and restarts it.
"""
import json
import sys


def evaluate(request):
    # return {"pool": [3, 5, 2], "total": 10}
    # return {"pool": [...], "total": ..., "seeded": False}  # rolled at random
    # return {"results": [{"pool": [...], "total": ...}, ...]}  # a repeat (xN)
    return {"error": "not implemented: " + request["notation"]}


for line in sys.stdin:
    if line.strip():
        request = json.loads(line)
        response = evaluate(request)
        response["id"] = request["id"]
        print(json.dumps(response), flush=True)
