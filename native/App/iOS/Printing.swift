import UIKit

/// Prints a document through iOS's print sheet: the same pages as its PDF.
enum Printing {
    static func print(pdf data: Data, title: String) {
        let controller = UIPrintInteractionController.shared
        let info = UIPrintInfo.printInfo()
        info.jobName = title
        info.outputType = .general
        controller.printInfo = info
        controller.printingItem = data
        controller.present(animated: true)
    }
}
