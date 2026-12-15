// Generate the Finder icon resource once when the compass artwork changes.
import AppKit

let files = FileManager.default
let scratch = files.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".html")
try Data().write(to: scratch, options: .withoutOverwriting)
defer { try? files.removeItem(at: scratch) }
guard let image = NSImage(contentsOfFile: "web/atlas-ui/atlas-icon.png"),
      NSWorkspace.shared.setIcon(image, forFile: scratch.path, options: []) else {
    throw CocoaError(.fileWriteUnknown)
}
let fork = try Data(contentsOf: URL(fileURLWithPath: scratch.path + "/..namedfork/rsrc"))
try fork.write(to: URL(fileURLWithPath: "art/atlas-icon.rsrc"), options: .atomic)
