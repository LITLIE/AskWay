"""Static XML component checks; this does not measure/render Android views."""
from pathlib import Path
import xml.etree.ElementTree as ET

root_dir = Path(__file__).resolve().parents[1] / "app/src/main"
android = "{http://schemas.android.com/apk/res/android}"
all_xml = list(root_dir.rglob("*.xml"))
for path in all_xml:
    ET.parse(path)

checks = {
    "fragment_trip_list.xml": ("rv_spots", ("btn_enter", "btn_refresh", "btn_warnings", "btn_history", "btn_logout")),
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
    else:
        scroll = root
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
        assert ids["map_container"].get(android + "layout_height") == "170dp"
        for control in ("btn_manual_select", "btn_manual_arrive"):
            assert ids[control].get(android + "layout_width") == "match_parent", control
        for control in ("btn_play_pause", "btn_stop"):
            assert ids[control].get(android + "layout_width") == "0dp" and ids[control].get(android + "layout_weight") == "1"
            assert ids[control].get(android + "minHeight") == "48dp", control
    print(f"{name}: one scroll content child; expanding list; {len(controls)} required controls reachable in scroll hierarchy")

print(f"Parsed {len(all_xml)} XML files. Static component structure checks passed.")
