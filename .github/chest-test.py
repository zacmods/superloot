"""Boot-test helper: generates a 256x256 area on the running test server and checks SuperLoot's chests."""
import re, socket, struct, sys, time


def packet(sock, kind, text):
    body = struct.pack('<ii', 1, kind) + text.encode() + b'\0\0'
    sock.sendall(struct.pack('<i', len(body)) + body)

    def read(n):
        data = b''
        while len(data) < n:
            part = sock.recv(n - len(data))
            if not part:
                raise SystemExit('The server closed the connection')
            data += part
        return data

    reply = read(struct.unpack('<i', read(4))[0])
    return struct.unpack('<i', reply[:4])[0], reply[8:-2].decode(errors='replace')


sock = socket.create_connection(('127.0.0.1', 25575), timeout=300)
if packet(sock, 3, 'boot-test')[0] == -1:
    raise SystemExit('RCON login failed')


def run(command):
    answer = packet(sock, 2, command)[1]
    print('>', command, '->', answer[:200])
    return answer


# Far from spawn, one full 16x16-chunk area (a multiple of 256 blocks).
run('forceload add 5120 5120 5375 5375')
found = {}
deadline = time.time() + 240
stable_since = time.time()
while time.time() < deadline:
    log = open(sys.argv[1], errors='replace').read()
    now = {}
    for quality, x, y, z in re.findall(r'Placed (\w+) chest at .*?x=(-?\d+), y=(-?\d+), z=(-?\d+)', log):
        if 5120 <= int(x) <= 5375 and 5120 <= int(z) <= 5375:
            now[(int(x), int(y), int(z))] = quality
    if now != found:
        found, stable_since = now, time.time()
    if len(found) >= 2 and time.time() - stable_since > 45:
        break
    time.sleep(3)

print(len(found), 'chests in the area:', found)
good = 0
for (x, y, z), quality in found.items():
    for _ in range(20):
        answer = run(f'data get block {x} {y} {z} LootTable')
        if 'superloot:chests/' + quality in answer:
            good += 1
            break
        time.sleep(2)
loot = [run(f'loot spawn 5130 200 5130 loot superloot:chests/{q}') for q in ('common', 'rare')]
if not found or good != len(found) or len(found) > 6:
    raise SystemExit(f'Only {good} of {len(found)} chests were right')
if not all('Dropped' in answer for answer in loot):
    raise SystemExit('A loot table did not give any items')
print('All chests and both loot tables are good')
