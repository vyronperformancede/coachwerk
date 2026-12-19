import SwiftUI

@main
struct A1WatchApp: App {
    @StateObject private var model = WatchModel.shared
    @StateObject private var workout = WorkoutManager()

    var body: some Scene {
        WindowGroup {
            TabView {
                TodayView().environmentObject(model)
                WorkoutView().environmentObject(workout).environmentObject(model)
            }
            .tabViewStyle(.page)
        }
    }
}
