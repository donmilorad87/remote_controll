import 'package:flutter_test/flutter_test.dart';
import 'package:remotecontrol_mobile/main.dart';

void main() {
  testWidgets('app starts on the discovery screen', (tester) async {
    await tester.pumpWidget(const RemoteControlApp());
    expect(find.text('RemoteControl'), findsOneWidget);
    expect(find.text('Searching for desktops on your network...'), findsOneWidget);
  });
}
