"""Binary carrotNavi service 21 fixtures for the phone v2.18 compact format."""
import struct


def nav_record(generation=1, published=1_000_000_000, session='local', connected=True,
               active=True, off_route=False, road='시범로', main='좌회전', turn_distance=100, lane=(0, 1, 1),
               lane_distance=82, lamps=(1, 1, 0, 0, 0), signal_distance=65, junction_distance=90,
               current_lane=True, latitude=37.57, longitude=126.98, version=1, heading=180., speed=40.,
               remaining_m=420, remaining_sec=40, route_present=True, route_status=True):
    """Lamps are wire order (red, left, green, right, uturn), values 1=valid+on, 0=valid+off, None=invalid."""
    def pack(fmt, *v): return struct.pack('<' + fmt, *v)
    def text(v):
        data = v.encode()
        return pack('H', len(data)) + data
    def guide(show):
        return pack('Biii', show, turn_distance, 11, 12) + text('다음 도로') + text(main) + pack('Bdd', 0, 0, 0)
    def group(show):
        return pack('BhiBH', show, len(lane), lane_distance, show, len(lane)) + pack('h' * len(lane), *lane)

    prefix = pack('HQ', version, generation) + text(session) + pack('QB', published, connected)
    vehicle = pack('Bddff', 1, latitude, longitude, heading, speed) + text(road)
    # Keep all unconsumed fields structurally populated so wrong offsets are caught.
    sdi = pack('Biihiihi', 1, 1, 2, 3, 4, 5, 6, 7)
    speed = pack('Bh', 1, 80) + sdi * 2 + pack('BBhfffifBB', 1, 0, 90, 9., 10., 100., 10, .2, 0, 0)
    signals = pack('Bi', 1, signal_distance)
    for value in lamps:
        signals += pack('BBh', value is not None, value == 1, 30)
    signals += pack('Bh', 1, 30)
    tail = pack('Bii', 1, junction_distance, 97)
    route = pack('BiiiiBddff', route_present, remaining_m, remaining_sec, 10, 430, 2, latitude, longitude, .001, .002)
    data = (prefix + vehicle + guide(True) + guide(False) + group(current_lane) + pack('B', 1)
            + group(True) + speed + signals + tail + route + pack('BBB', active, off_route, route_status))
    return b'CVS1' + pack('BBH', 21, 0, generation % 65536) + data
