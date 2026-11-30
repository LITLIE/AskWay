"""Static XML component checks; this does not measure/render Android views."""
from pathlib import Path
import xml.etree.ElementTree as ET

root_dir = Path(__file__).resolve().parents[1] / "app/src/main"
android = "{http://schemas.android.com/apk/res/android}"
all_xml = list(root_dir.rglob("*.xml"))
for path in all_xml:
    ET.parse(path)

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

nav = ET.parse(root_dir / "res/menu/main_navigation.xml").getroot()
assert [node.get(android + "title") for node in nav] == ["发现", "社区", "问途", "行程", "我的"]
print("main_navigation.xml: five complete destinations")
print(f"Parsed {len(all_xml)} XML files. Static component structure checks passed.")
