import SwiftUI
import WidgetKit

@main
struct A1WidgetsBundle: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        MacrosWidget()
        TrainingWidget()
        WaterWidget()
        HabitsWidget()
        RecoveryWidget()
        TimerLiveActivity()
        if #available(iOS 17.0, *) {
            CustomWidget()
        }
    }
}
