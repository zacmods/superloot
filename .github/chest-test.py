"""Boot-test helper: generates part of the Overworld and the Nether on the running test server and checks SuperLoot's chests."""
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


def check(dimension, prefix, fewest, most):
    """Generates 256x256 blocks (a whole Overworld area, or four Nether ones) and checks every chest in them."""
    at = f'execute in minecraft:{dimension} '
    # Far from spawn, and a multiple of 256 blocks.
    run(at + 'run forceload add 5120 5120 5375 5375')
    found = {}
    deadline = time.time() + 240
    stable_since = time.time()
    while time.time() < deadline:
        log = open(sys.argv[1], errors='replace').read()
        now = {}
        for quality, x, y, z in re.findall(r'Placed (\w+) chest at .*?x=(-?\d+), y=(-?\d+), z=(-?\d+)', log):
            if quality in (prefix + 'common', prefix + 'rare') and 5120 <= int(x) <= 5375 and 5120 <= int(z) <= 5375:
                now[(int(x), int(y), int(z))] = quality
        if now != found:
            found, stable_since = now, time.time()
        if len(found) >= 2 and time.time() - stable_since > 45:
            break
        time.sleep(3)

    print(len(found), f'chests in the {dimension}:', found)
    good = 0
    for (x, y, z), quality in found.items():
        for _ in range(20):
            if 'superloot:chests/' + quality in run(f'{at}run data get block {x} {y} {z} LootTable'):
                good += 1
                break
            time.sleep(2)
        for block in ('air', 'cave_air', 'lava', 'nether_wart_block', 'warped_wart_block', 'shroomlight'):
            if 'passed' in run(f'{at}if block {x} {y - 1} {z} minecraft:{block}').lower():
                raise SystemExit(f'The chest at {x} {y} {z} sits on {block}')
        if dimension == 'the_nether' and not 2 <= y <= 116:
            raise SystemExit(f'The chest at {x} {y} {z} is at a bad height')
    if good != len(found) or not fewest <= len(found) <= most:
        raise SystemExit(f'{dimension}: {good} of {len(found)} chests were right; expected {fewest} to {most} chests')


def check_loot(table):
    """Fills a chest many times: stack sizes, enchantments and potion types are silently dropped if the game can't read them."""
    biggest = 0
    for _ in range(40):
        run('setblock 5130 250 5130 minecraft:air')
        run('setblock 5130 250 5130 minecraft:chest')
        run(f'loot insert 5130 250 5130 loot superloot:chests/{table}')
        items = run('data get block 5130 250 5130 Items')
        biggest = max([biggest] + [int(n) for n in re.findall(r'[Cc]ount: (\d+)', items)])
        if '"minecraft:book"' in items:
            raise SystemExit(f'{table}: a book has no enchantment: {items}')
        if '"minecraft:potion"' in items and 'fire_resistance' not in items:
            raise SystemExit(f'{table}: a potion is not fire resistance: {items}')
    run('setblock 5130 250 5130 minecraft:air')
    if biggest < 4:
        raise SystemExit(f'{table}: stack sizes are ignored (the biggest stack was {biggest})')


# The settings are on High: 2-3 chests of each kind per area.
check('overworld', '', 1, 6)
check('the_nether', 'nether_', 6, 12)
for table in ('common', 'rare', 'nether_common', 'nether_rare'):
    check_loot(table)
print('All chests and all four loot tables are good')
