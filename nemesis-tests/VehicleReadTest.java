package kr.carrot.tmwidget;

import java.util.Map;

public final class VehicleReadTest {
    public static void main(String[] args) {
        Map<String, String> raw = HmgRead.parseVehicle("speed 42.5\ngear.park 0\nsteering.angle -25.5\n"
                + "brake.pressure -\nparked 1\nprivate extra\n", "speed", "gear.park", "steering.angle", "brake.pressure", "parked");
        VehicleReadings.Values values = VehicleReadings.values(raw, 1000);
        if (values.speedKph != 43 || values.park != 0 || values.steering != -25.5f || !Float.isNaN(values.brake)) {
            throw new AssertionError("declared speed, gear, wheel and unavailable pressure");
        }
        if (raw.containsKey("private") || !values.fresh(2400) || values.fresh(4000) || values.fresh(999)) {
            throw new AssertionError("bounded attributes and monotonic expiry");
        }
        VehicleReadings.Values invalid = VehicleReadings.values(HmgRead.parseVehicle(
                "speed NaN\nsteering.angle 721\ngear.park 2\nbrake.pressure -7\n",
                "speed", "steering.angle", "gear.park", "brake.pressure"), 1300);
        if (invalid.speedKph != -1 || invalid.park != -1 || !Float.isNaN(invalid.steering) || !Float.isNaN(invalid.brake)) {
            throw new AssertionError("out-of-range live values are unavailable");
        }
        System.out.println("PASS official HMG reads, unavailable values and monotonic expiry");
    }
}
