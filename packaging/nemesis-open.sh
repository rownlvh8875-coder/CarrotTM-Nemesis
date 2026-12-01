#!/system/bin/sh
exec am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER \
    -n kr.carrot.tmwidget/.OrbitActivity
