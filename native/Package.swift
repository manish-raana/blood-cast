// swift-tools-version:6.0
import PackageDescription

// BloodCastMedia: the only native code in BloodCast besides Blood's own UI host.
// The app links it as a dynamic library and talks to it through CBloodCast/include/bloodcast_media.h.
let package = Package(
    name: "BloodCastMedia",
    platforms: [.macOS(.v15)],
    products: [
        .library(name: "BloodCastMedia", type: .dynamic, targets: ["BloodCastMedia"])
    ],
    dependencies: [
        // Pinned: RTMP and RTMPS transport. Capture, encoding and mixing are our own.
        .package(url: "https://github.com/HaishinKit/HaishinKit.swift", exact: "2.3.3")
    ],
    targets: [
        .target(name: "CBloodCast"),
        .target(
            name: "BloodCastMedia",
            dependencies: [
                "CBloodCast",
                .product(name: "HaishinKit", package: "HaishinKit.swift"),
                .product(name: "RTMPHaishinKit", package: "HaishinKit.swift"),
            ],
            swiftSettings: [.swiftLanguageMode(.v5)],
            // The zoom, cursor and layout maths, written in Blood (`motion/`). `scripts/native.sh` builds it.
            linkerSettings: [.unsafeFlags(["\(Context.packageDirectory)/.build/libmotion.a"])]
        ),
    ]
)
