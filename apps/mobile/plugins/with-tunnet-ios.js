const { withXcodeProject } = require("expo/config-plugins");

// Expo has no first-party way to add an app extension, and the Packet Tunnel
// provider that hosts the agent has to be one. Its sources stay in the local
// Expo module; the generated project only references them.
const targetName = "TunnetTunnel";
const sourceRoot = "../modules/tunnet-native/ios/Tunnel";
const sources = [
  "PacketTunnelProvider.swift",
  "EnclaveSealer.swift",
  "../Shared/TunnelMessage.swift",
];
const linkerFlags = [
  "-ltunnet_mobile",
  "-framework NetworkExtension",
  "-framework Security",
  "-framework SystemConfiguration",
];

function quoted(value) {
  return `"${value}"`;
}

module.exports = function withTunnetIos(config) {
  return withXcodeProject(config, (projectConfig) => {
    const bundleIdentifier = projectConfig.ios?.bundleIdentifier;
    if (!bundleIdentifier) {
      throw new Error(
        "Tunnet iOS config plugin requires ios.bundleIdentifier.",
      );
    }
    const project = projectConfig.modResults;
    if (project.pbxTargetByName(targetName)) {
      throw new Error(
        `Tunnet iOS config plugin found an existing ${targetName} target.`,
      );
    }

    // addTarget links the app to the extension only if these sections exist,
    // and a project without other target dependencies has neither.
    const objects = project.hash.project.objects;
    objects.PBXTargetDependency ??= {};
    objects.PBXContainerItemProxy ??= {};

    const appTarget = project.getFirstTarget().firstTarget;
    const appConfigurations =
      project.pbxXCConfigurationList()[appTarget.buildConfigurationList]
        .buildConfigurations;
    const deploymentTarget =
      project.pbxXCBuildConfigurationSection()[appConfigurations[0].value]
        .buildSettings.IPHONEOS_DEPLOYMENT_TARGET;

    const target = project.addTarget(
      targetName,
      "app_extension",
      targetName,
      `${bundleIdentifier}.tunnel`,
    );

    project.addBuildPhase(
      [],
      "PBXShellScriptBuildPhase",
      "Build tunnet-mobile",
      target.uuid,
      {
        shellPath: "/bin/sh",
        shellScript: `"$SRCROOT/${sourceRoot}/build-rust.sh"`,
        outputPaths: [quoted("$(BUILT_PRODUCTS_DIR)/libtunnet_mobile.a")],
      },
    );
    // The script's inputs are the whole Rust workspace, which cargo tracks.
    for (const phase of Object.values(objects.PBXShellScriptBuildPhase)) {
      if (phase.name === quoted("Build tunnet-mobile")) {
        phase.alwaysOutOfDate = 1;
      }
    }

    const group = project.addPbxGroup(sources, targetName, sourceRoot);
    const mainGroup = project.getFirstProject().firstProject.mainGroup;
    project.addToPbxGroup(group.uuid, mainGroup);
    project.addBuildPhase(
      sources,
      "PBXSourcesBuildPhase",
      "Sources",
      target.uuid,
    );
    project.addBuildPhase(
      [],
      "PBXFrameworksBuildPhase",
      "Frameworks",
      target.uuid,
    );

    const settings = {
      CODE_SIGN_ENTITLEMENTS: quoted(`${sourceRoot}/TunnetTunnel.entitlements`),
      CURRENT_PROJECT_VERSION: quoted(projectConfig.ios.buildNumber ?? "1"),
      ENABLE_USER_SCRIPT_SANDBOXING: "NO",
      INFOPLIST_FILE: quoted(`${sourceRoot}/Info.plist`),
      IPHONEOS_DEPLOYMENT_TARGET: deploymentTarget,
      MARKETING_VERSION: quoted(projectConfig.version ?? "1.0.0"),
      OTHER_LDFLAGS: ["$(inherited)", ...linkerFlags].map(quoted),
      SWIFT_INCLUDE_PATHS: quoted(
        "$(SRCROOT)/../../../crates/tunnet-mobile/include",
      ),
      SWIFT_OBJC_BRIDGING_HEADER: quoted(
        `${sourceRoot}/TunnetTunnel-Bridging-Header.h`,
      ),
      SWIFT_VERSION: "5.0",
      TARGETED_DEVICE_FAMILY: quoted("1,2"),
    };
    if (projectConfig.ios.appleTeamId) {
      settings.DEVELOPMENT_TEAM = projectConfig.ios.appleTeamId;
    }
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const configuration of Object.values(configurations)) {
      if (configuration.buildSettings?.PRODUCT_NAME === quoted(targetName)) {
        Object.assign(configuration.buildSettings, settings);
      }
    }

    return projectConfig;
  });
};
