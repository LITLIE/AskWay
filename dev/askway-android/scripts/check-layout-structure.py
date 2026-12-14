"""Static XML component checks; this does not measure/render Android views."""
from pathlib import Path
import xml.etree.ElementTree as ET

root_dir = Path(__file__).resolve().parents[1] / "app/src/main"
android = "{http://schemas.android.com/apk/res/android}"
all_xml = list(root_dir.rglob("*.xml"))
for path in all_xml:
    ET.parse(path)

# Layout-level accessibility contracts. These assertions check declared
# minimum sizes and hierarchy; they do not measure the rendered Android view.
manifest = ET.parse(root_dir / "AndroidManifest.xml").getroot()
main_activity = next(node for node in manifest.iter() if node.get(android + "name") == ".MainActivity")
assert "adjustResize" in main_activity.get(android + "windowSoftInputMode", ""), "planning composer must remain reachable above the IME"
main_layout = ET.parse(root_dir / "res/layout/activity_main.xml").getroot()
assert main_layout.get(android + "fitsSystemWindows") == "true", "app chrome must respect status/navigation insets"
navigation = next(node for node in main_layout.iter() if node.tag.endswith("BottomNavigationView"))
assert navigation.get(android + "minHeight") == "64dp", "bottom navigation needs a stable touch region"

theme = ET.parse(root_dir / "res/values/themes.xml").getroot()
theme_style = next(node for node in theme.iter("style") if node.get("name") == "Theme.AskWay")
theme_items = {node.get("name"): node.text for node in theme_style.findall("item")}
assert theme_items.get("materialButtonStyle") == "@style/AskWay.Button"
button_style = next(node for node in theme.iter("style") if node.get("name") == "AskWay.Button")
button_min = next(node.text for node in button_style.findall("item") if node.get("name") == "android:minHeight")
assert button_min == "48dp", "default Material buttons must keep a 48dp touch target"

for path in (root_dir / "res/layout").glob("*.xml"):
    for node in ET.parse(path).getroot().iter("Button"):
        height = node.get(android + "minHeight", "0dp")
        assert height.endswith("dp") and int(height.removesuffix("dp")) >= 48, (path.name, node.get(android + "id"), "platform Button needs an explicit 48dp target")

day_bars = ET.parse(root_dir / "res/values/system_ui.xml").getroot()
night_bars = ET.parse(root_dir / "res/values-night/system_ui.xml").getroot()
assert day_bars.find("bool").text == "true" and night_bars.find("bool").text == "false", "system bar icon contrast must follow the theme"

checks = {
    "fragment_trip_detail.xml": ("rv_steps", ("btn_track", "btn_play_pause", "btn_stop", "btn_manual_select", "btn_manual_arrive", "btn_navigate", "btn_warnings", "btn_primary", "btn_guide_text", "btn_route_details", "btn_all_steps", "btn_refresh_route", "btn_location_settings", "btn_location_service")),
}
for name, (list_id, controls) in checks.items():
    root = ET.parse(root_dir / "res/layout" / name).getroot()
    ids = {node.get(android + "id", "").removeprefix("@+id/"): node for node in root.iter()}
    if name == "fragment_trip_detail.xml":
        assert root.tag == "LinearLayout", "player must have a fixed region outside the route scroll"
        scroll = ids["route_scroll"]
        assert scroll.get(android + "layout_height") == "0dp" and scroll.get(android + "layout_weight") == "1"
        parents = {child: parent for parent in root.iter() for child in parent}
        for control in ("btn_play_pause", "btn_stop", "tv_now_playing", "tv_audio_source"):
            node = ids[control]
            while node in parents:
                node = parents[node]
                assert "ScrollView" not in node.tag, (control, "must remain reachable when the route is scrolled")
        assert ids["player_bar"] in list(root), "fixed player must participate in layout, not obscure the route"
    assert scroll.tag == "androidx.core.widget.NestedScrollView", (name, "route is not scrollable")
    assert scroll.get(android + "fillViewport") == "true", name
    assert len(scroll) == 1 and scroll[0].tag == "LinearLayout", (name, "scroll must have one content child")
    assert scroll[0].get(android + "layout_height") == "wrap_content", name
    recycler = ids[list_id]
    assert recycler.get(android + "layout_height") == "wrap_content", (name, "list must expand with content")
    assert recycler.get(android + "layout_weight") is None, (name, "weighted list may be squeezed out")
    assert recycler.get(android + "nestedScrollingEnabled") == "false", name
    for control in controls:
        assert control in ids, (name, "missing control", control)
        assert ids[control].get(android + "layout_height") == "wrap_content", (name, control)
    if name == "fragment_trip_detail.xml":
        order = list(root.iter())
        for control in ("btn_primary", "btn_guide_text"):
            assert order.index(ids[control]) < order.index(recycler), (control, "must be before full route list")
        assert recycler.get(android + "visibility") == "gone", "full route starts collapsed"
        assert 170 <= int(ids["map_container"].get(android + "layout_height", "0dp").removesuffix("dp")) <= 260
        for control in ("btn_manual_select", "btn_manual_arrive"):
            assert ids[control].get(android + "layout_width") == "match_parent", control
        for control in ("btn_play_pause", "btn_stop"):
            assert ids[control].get(android + "layout_width") == "0dp" and float(ids[control].get(android + "layout_weight", "0")) > 0
            assert ids[control].get(android + "minHeight") == "48dp", control
    print(f"{name}: one scroll content child; expanding list; {len(controls)} required controls reachable in scroll hierarchy")

journeys = ET.parse(root_dir / "res/layout/fragment_trip_list.xml").getroot()
journey_ids = {node.get(android + "id", "").removeprefix("@+id/"): node for node in journeys.iter()}
assert journeys.tag == "androidx.core.widget.NestedScrollView"
assert len(journeys) == 1 and journeys[0].tag == "LinearLayout"
assert journey_ids["rv_journeys"].get(android + "layout_height") == "wrap_content"
assert journey_ids["rv_journeys"].get(android + "nestedScrollingEnabled") == "false", "travel cards share the page scroll without competing gestures"
assert not ({"et_account", "et_password", "btn_login", "btn_set_base_url"} & journey_ids.keys()), "account and technical settings belong in My"
for control in ("btn_plan", "btn_refresh", "btn_account", "tv_list_status", "tv_empty"):
    assert control in journey_ids
print("fragment_trip_list.xml: scrollable travel cards; account/configuration removed from travel list")

planning = ET.parse(root_dir / "res/layout/fragment_planning.xml").getroot()
planning_ids = {node.get(android + "id", "").removeprefix("@+id/"): node for node in planning.iter()}
assert planning.tag == "LinearLayout"
planning_scroll = planning_ids["planning_scroll"]
assert planning_scroll.get(android + "layout_height") == "0dp" and planning_scroll.get(android + "layout_weight") == "1"
assert planning_scroll.get(android + "fillViewport") == "true"
descendants = set(planning_scroll.iter())
for control in ("et_message", "btn_send"):
    assert planning_ids[control] not in descendants, "message composer must remain reachable while the draft scrolls"
assert planning_ids["et_message"].get(android + "saveEnabled") == "false", "input must not enter Android view-state persistence"
for control in ("btn_generate", "btn_save", "btn_adopt", "btn_undo", "btn_confirm_save", "btn_retry", "planning_map"):
    assert control in planning_ids
print("fragment_planning.xml: draft scroll and fixed composer; generation/comparison/review/retry controls present")

touch_targets = {
    "item_activity.xml": ("tv_meta", "btn_arrived", "btn_completed", "btn_play"),
    "item_planning_stop.xml": ("tv_stop_transport", "btn_stop_edit"),
}
for name, controls in touch_targets.items():
    root = ET.parse(root_dir / "res/layout" / name).getroot()
    ids = {node.get(android + "id", "").removeprefix("@+id/"): node for node in root.iter()}
    for control in controls:
        node = ids[control]
        height = node.get(android + "minHeight", "0dp")
        if node.tag.endswith("MaterialButton") and not height.endswith("dp"):
            height = button_min
        assert height.endswith("dp") and int(height.removesuffix("dp")) >= 48, (name, control, "touch target below 48dp")
    print(f"{name}: interactive route controls declare at least 48dp touch targets")

planning_code = (root_dir / "java/com/askway/app/planning/PlanningFragment.kt").read_text(encoding="utf-8")
assert planning_code.count("minHeight=dp(48);gravity=Gravity.CENTER_VERTICAL") >= 2, "generated route-leg text actions need 48dp targets"
assert "row.tvStopTransport.minHeight = dp(48)" in planning_code

nav = ET.parse(root_dir / "res/menu/main_navigation.xml").getroot()
assert [node.get(android + "title") for node in nav] == ["发现", "社区", "问途", "行程", "我的"]
print("main_navigation.xml: five complete destinations")
print(f"Parsed {len(all_xml)} XML files. Static component structure checks passed.")
