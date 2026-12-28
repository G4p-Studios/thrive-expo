Pod::Spec.new do |s|
  s.name           = 'PushKeys'
  s.version        = '1.0.0'
  s.summary        = 'Keys for decrypting push notifications'
  s.description    = 'Creates the Web Push keys and shares them with the notification extension'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
