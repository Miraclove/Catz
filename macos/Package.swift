// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "CatzMac",
    platforms: [.macOS(.v13)],
    products: [.executable(name: "CatzMac", targets: ["CatzMac"])],
    targets: [
        .executableTarget(name: "CatzMac"),
        .testTarget(name: "CatzMacTests", dependencies: ["CatzMac"]),
    ]
)
