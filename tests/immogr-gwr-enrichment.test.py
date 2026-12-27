import importlib.util
import json
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "immogr-gwr-enrichment.py"
spec = importlib.util.spec_from_file_location("immogr_gwr_enrichment", MODULE_PATH)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

SAMPLE = """<?xml version="1.0"?>
<maddResponse xmlns="http://www.ech.ch/xmlns/eCH-0206/2">
 <status><code>100</code><message>OK</message></status>
 <buildingList><buildingItem><EGID>123</EGID>
  <building><buildingCategory>1020</buildingCategory><surfaceAreaOfBuilding>120</surfaceAreaOfBuilding><numberOfFloors>3</numberOfFloors><dateOfConstruction><dateOfConstruction>1998</dateOfConstruction></dateOfConstruction></building>
  <buildingEntranceList><buildingEntranceItem><buildingEntrance>
   <EGAID>456</EGAID><buildingEntranceNo>7</buildingEntranceNo>
   <coordinates><east>2760000.1</east><north>1210000.2</north></coordinates>
   <street><streetNameList><streetNameItem><descriptionLong>Via Centrale</descriptionLong></streetNameItem></streetNameList></street>
   <locality><swissZipCode>7000</swissZipCode><placeName>Chur</placeName></locality>
  </buildingEntrance><dwellingList><dwellingItem><EWID>1</EWID><dwelling><noOfHabitableRooms>3.5</noOfHabitableRooms><surfaceAreaOfDwelling>85</surfaceAreaOfDwelling><yearOfConstruction>1998</yearOfConstruction></dwelling></dwellingItem></dwellingList></buildingEntranceItem></buildingEntranceList>
  <realestateIdentificationList><realestateIdentificationItem><EGRID>CH123</EGRID><number>99</number></realestateIdentificationItem></realestateIdentificationList>
 </buildingItem></buildingList>
</maddResponse>"""


class GwrEnrichmentTests(unittest.TestCase):
    def test_parse_public_dwelling_with_address_and_identifiers(self):
        rows = module.records_from_response(ET.fromstring(SAMPLE), "chur", "Chur", "2026-12-03T00:00:00Z")
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["identity"]["EGID"], "123")
        self.assertEqual(row["identity"]["EGAID"], "456")
        self.assertEqual(row["identity"]["EWID"], "1")
        self.assertEqual(row["identity"]["EGRID"], "CH123")
        self.assertEqual(row["address"]["street"], "Via Centrale")
        self.assertEqual(row["address"]["houseNumber"], "7")
        self.assertEqual(row["dwelling"]["rooms"], "3.5")
        self.assertEqual(row["dwelling"]["areaM2"], "85")
        self.assertNotIn("owner", json.dumps(row).lower())

    def test_building_without_dwelling_is_retained_as_entrance(self):
        marker = "<dwellingList><dwellingItem><EWID>1</EWID><dwelling><noOfHabitableRooms>3.5</noOfHabitableRooms><surfaceAreaOfDwelling>85</surfaceAreaOfDwelling><yearOfConstruction>1998</yearOfConstruction></dwelling></dwellingItem></dwellingList>"
        rows = module.records_from_response(ET.fromstring(SAMPLE.replace(marker, "")), "chur", "Chur", "2026-12-03T00:00:00Z")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["recordType"], "gwr_building_entrance")
        self.assertIsNone(rows[0]["identity"]["EWID"])

    def test_request_uses_exact_locality(self):
        xml = module.request_xml("Domat/Ems").decode()
        self.assertIn("<eCH-0206:operator>equalTo</eCH-0206:operator>", xml)
        self.assertIn("Domat/Ems", xml)
        self.assertIn("placeName", xml)


    def test_localities_filed_under_other_place_names_are_asked_for_too(self):
        self.assertIn("Flims Dorf", module.place_names("flims", "Flims"))
        self.assertEqual(module.place_names("chur", "Chur"), ["Chur"])

    def test_parse_exact_swiss_property_address(self):
        parsed = module.parse_property_address("Via Crusch 5, 7402 Bonaduz")
        self.assertEqual(parsed, {"street": "Via Crusch", "houseNumber": "5",
                                  "postcode": "7402", "locality": "Bonaduz"})

    def test_property_review_keeps_all_ids_and_does_not_attribute_unit(self):
        properties = [
            {"propertyId": "p-1", "localityId": "chur",
             "displayName": "Flat", "address": "Via Centrale 7, 7000 Chur",
             "rooms": 3.5, "areaSqm": 85},
            {"propertyId": "p-2", "localityId": "chur",
             "displayName": "Unknown address", "address": None},
        ]
        gwr_rows = module.records_from_response(
            ET.fromstring(SAMPLE), "chur", "Chur", "2026-12-03T00:00:00Z")
        rows, summary = module.build_property_review_rows(
            properties, gwr_rows, "2026-12-06T00:00:00Z")
        self.assertEqual([x["propertyId"] for x in rows], ["p-1", "p-2"])
        self.assertEqual(rows[0]["matchStatus"],
                         "EXACT_BUILDING_ENTRANCE_MATCH_DWELLING_DATA_AVAILABLE")
        self.assertEqual(rows[0]["unitAttribution"], "NOT_ESTABLISHED")
        self.assertEqual(rows[1]["matchStatus"], "ADDRESS_NOT_PARSEABLE")
        self.assertEqual(summary["totalProperties"], 2)
        self.assertEqual(summary["exactBuildingEntranceMatches"], 1)

    def test_multiple_dwellings_remain_candidates_not_unit_matches(self):
        properties = [{"propertyId": "p-3", "localityId": "chur",
                       "address": "Via Centrale 7, 7000 Chur"}]
        xml = SAMPLE.replace(
            "</dwellingList>",
            "<dwellingItem><EWID>2</EWID><dwelling><noOfHabitableRooms>2.5</noOfHabitableRooms></dwelling></dwellingItem></dwellingList>")
        gwr_rows = module.records_from_response(
            ET.fromstring(xml), "chur", "Chur", "2026-12-06T00:00:00Z")
        rows, _ = module.build_property_review_rows(
            properties, gwr_rows, "2026-12-06T00:00:00Z")
        self.assertEqual(rows[0]["candidateCount"], 2)
        self.assertEqual(rows[0]["matchStatus"],
                         "EXACT_BUILDING_ENTRANCE_MATCH_MULTIPLE_DWELLING_CANDIDATES")
        self.assertEqual(rows[0]["unitAttribution"], "NOT_ESTABLISHED")


if __name__ == "__main__":
    unittest.main()
