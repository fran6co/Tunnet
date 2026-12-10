Pod::Spec.new do |s|
  s.name           = 'TunnetNative'
  s.version        = '1.0.0'
  s.summary        = 'Tunnet native bridge'
  s.description    = 'Drives the Tunnet Packet Tunnel extension from the app.'
  s.license        = 'MPL-2.0'
  s.author         = 'Tunnet'
  s.homepage       = 'https://github.com/tunnetio/Tunnet'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/tunnetio/Tunnet.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Tunnel/ belongs to the extension target, which plugins/with-tunnet-ios.js adds.
  s.source_files = 'App/**/*.swift', 'Shared/**/*.swift'
  s.frameworks = 'NetworkExtension'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
