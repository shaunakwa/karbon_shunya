// XYZ Company: energy audit sample (FY 2024-25).
// Values come from a source audit report by an accredited energy auditor (name withheld), except the ones listed in DUMMY_VALUES
// and the ASSUMPTIONS, which the report does not give. Every DUMMY value is listed on screen and in the report.
import { SAMPLE } from './sample.js'

export const XYZ_NOTICE = 'XYZ Company sample: values come from the audit report; those marked DUMMY or ASSUMPTION are not in the report and are not real plant data.'

export const DUMMY_VALUES = [
  ['Company profile', 'Year established (2000)', 'DUMMY', 'Not in the report'],
  ['Company profile', 'Rated capacity (600,000 MT/yr)', 'DUMMY', 'Not in the report'],
  ['Company profile', 'Baseline emissions FY 2023-24 (82,000 tCO2e/yr)', 'DUMMY', 'Not in the report'],
  ['Energy sources', 'Diesel price (Rs 90/L)', 'DUMMY', 'No diesel price in the report'],
  ['Power', 'Contract demand (15,000 kVA)', 'DUMMY', 'Not in the report'],
  ['Motors', 'Motor efficiency (88, 89, 92, 93 %)', 'DUMMY', 'Not in the report'],
  ['Instruments', 'Range, accuracy and calibration date', 'DUMMY', 'Not in the report'],
  ['Processes', 'Input and scrap quantities (yield 98, 97, 98, 99 %)', 'DUMMY', 'Not in the report; good output is from the report'],
  ['Power logger', 'kW readings (calculated from current)', 'DUMMY', 'Report kW readings are 0 or negative'],
  ['Circularity', 'Machine second life rows: age, condition, duty, hours, efficiencies, embodied carbon (40 kg per kW) and resale value', 'DUMMY', 'Rated kW and load % are from the report'],
  ['Circularity', 'Returned material rows (all fields)', 'DUMMY', 'The report has no returns data'],
  ['LCA', 'HR coil factor (2,300 kg CO2e/MT), freight (0.1 kg/t-km, 150 km), stage input and scrap, derived product tonnes, monthly split', 'DUMMY', 'See the note on the LCA page'],
  ['Assumption', 'Saleable output 3,17,225 MT (= CGL output)', 'ASSUMPTION', ''],
  ['Assumption', 'Boiler flue gas CO2 9.4 %', 'ASSUMPTION', ''],
  ['Assumption', 'Boiler benchmark efficiency 85 %', 'ASSUMPTION', ''],
  ['Assumption', 'Target power factor 0.99', 'ASSUMPTION', ''],
  ['Assumption', 'Maintenance limits UL 3.5 A, LL 2.2 A', 'ASSUMPTION', ''],
]

const REPORT = {
 "meta": {
  "title": "Detailed Energy and Carbon Audit Report",
  "client": "XYZ Company",
  "location": "Maharashtra, India",
  "address": "Plant address withheld",
  "reportRef": "MEA/XYZ/2024-25",
  "version": "1.0",
  "date": "2025-10-14",
  "products": "HRPO, CRFH, GI/GL coil, PPGI/PPGL colour-coated coil, profile and corrugated sheet",
  "fy": "2024-25",
  "lines": [
   "Pickling",
   "CGL",
   "CCL"
  ]
 },
 "company": {
  "established": "2000",
  "rated": "600000",
  "output": "317225",
  "baseline": "82000",
  "otherPlants": "Not disclosed",
  "otherSectors": "Not disclosed"
 },
 "schedule": [
  {
   "date": "18-Aug-2025",
   "time": "",
   "activity": "Boiler"
  },
  {
   "date": "18-Aug-2025",
   "time": "",
   "activity": "Transformer logging"
  },
  {
   "date": "18-Aug-2025",
   "time": "",
   "activity": "Chiller"
  },
  {
   "date": "18-Aug-2025",
   "time": "",
   "activity": "Cooling tower"
  },
  {
   "date": "19-Aug-2025",
   "time": "",
   "activity": "Transformer logging"
  },
  {
   "date": "19-Aug-2025",
   "time": "",
   "activity": "Compressor"
  },
  {
   "date": "19-Aug-2025",
   "time": "",
   "activity": "Motor loading"
  },
  {
   "date": "19-Aug-2025",
   "time": "",
   "activity": "Fans and blowers"
  },
  {
   "date": "20-Aug-2025",
   "time": "",
   "activity": "CGL line"
  },
  {
   "date": "20-Aug-2025",
   "time": "",
   "activity": "CCL line"
  },
  {
   "date": "20-Aug-2025",
   "time": "",
   "activity": "Ovens and mills"
  },
  {
   "date": "20-Aug-2025",
   "time": "",
   "activity": "Pickling line"
  },
  {
   "date": "21-Aug-2025",
   "time": "",
   "activity": "Mill"
  },
  {
   "date": "21-Aug-2025",
   "time": "",
   "activity": "AC measurement"
  },
  {
   "date": "22-Aug-2025",
   "time": "",
   "activity": "Lighting study"
  }
 ],
 "instruments": [
  {
   "name": "Power quality analyser (2 nos)",
   "parameter": "V, A, kW, kVA, kvar, PF, Hz, THD",
   "make": "Krykard ALM-31",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Ultrasonic flowmeter",
   "parameter": "Liquid flow",
   "make": "Microset MS UFM 3111H",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Thermal imager",
   "parameter": "Surface temperature (thermography)",
   "make": "Testo T869",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Air flow anemometer (2 nos)",
   "parameter": "Air velocity",
   "make": "MECO 961-P",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Infrared thermometer",
   "parameter": "Surface temperature",
   "make": "MX-tech DT-8811",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Flue gas analyser with probe",
   "parameter": "O2, CO, flue gas temperature",
   "make": "ACE-9000",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Digital lux meter",
   "parameter": "Illuminance (lux)",
   "make": "MECO R-LX50B",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Multi-stem thermometer (2 nos)",
   "parameter": "Temperature",
   "make": "ST-9283B",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Velocity sampler and pitot tube",
   "parameter": "Duct gas velocity",
   "make": "Vaibhav VVS5-01R44",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Sling psychrometer",
   "parameter": "Dry and wet bulb temperature",
   "make": "",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  },
  {
   "name": "Power clamp meter",
   "parameter": "A, V, kW",
   "make": "KUSAM-MECO 214460612",
   "range": "As per OEM",
   "accuracy": "±1%",
   "calibration": "2025-07-15"
  }
 ],
 "processes": [
  {
   "name": "Pickling line",
   "auxiliary": "No",
   "description": "Acid removal of rust and mill scale from HR coil",
   "input": "HR coil",
   "inputQty": "507516",
   "output": "Pickled HR coil (HRPO)",
   "outputQty": "497366",
   "waste": "10150 MT scrap",
   "utility": "Electricity; acid heated by ARP/boiler"
  },
  {
   "name": "Cold rolling mill",
   "auxiliary": "No",
   "description": "Reduces thickness of pickled coil at room temperature",
   "input": "Pickled HR coil",
   "inputQty": "422698",
   "output": "Cold rolled full hard coil (CRFH)",
   "outputQty": "410017",
   "waste": "12681 MT scrap",
   "utility": "Electricity"
  },
  {
   "name": "CGL (continuous galvanizing line)",
   "auxiliary": "No",
   "description": "Annealing furnace and hot-dip zinc / galvalume coating",
   "input": "CRFH coil",
   "inputQty": "323699",
   "output": "GI / GL coil",
   "outputQty": "317225",
   "waste": "6474 MT scrap",
   "utility": "Electricity, RLNG"
  },
  {
   "name": "CCL (colour coating line)",
   "auxiliary": "No",
   "description": "Paint coating and curing ovens",
   "input": "GI / GL coil",
   "inputQty": "114987",
   "output": "PPGI / PPGL coil",
   "outputQty": "113837",
   "waste": "1150 MT scrap",
   "utility": "Electricity, RLNG"
  },
  {
   "name": "ARP (acid regeneration plant)",
   "auxiliary": "Yes",
   "description": "Regenerates spent pickling acid",
   "input": "Spent acid",
   "inputQty": "",
   "output": "Regenerated acid",
   "outputQty": "",
   "waste": "",
   "utility": "RLNG, electricity"
  },
  {
   "name": "Boiler (6.3 TPH, runs at 2.4-2.5 TPH)",
   "auxiliary": "Yes",
   "description": "Steam for process heating",
   "input": "RLNG",
   "inputQty": "",
   "output": "Steam",
   "outputQty": "",
   "waste": "",
   "utility": "RLNG"
  },
  {
   "name": "Chiller plant (3 x 189 TR)",
   "auxiliary": "Yes",
   "description": "Process and comfort cooling",
   "input": "",
   "inputQty": "",
   "output": "Chilled water",
   "outputQty": "",
   "waste": "",
   "utility": "Electricity"
  },
  {
   "name": "Compressed air (centrifugal, 4000 CFM)",
   "auxiliary": "Yes",
   "description": "Plant compressed air, about 680 kW average",
   "input": "",
   "inputQty": "",
   "output": "Compressed air",
   "outputQty": "",
   "waste": "",
   "utility": "Electricity"
  },
  {
   "name": "Cooling towers",
   "auxiliary": "Yes",
   "description": "Heat rejection for chillers and process",
   "input": "",
   "inputQty": "",
   "output": "Cooling water",
   "outputQty": "",
   "waste": "",
   "utility": "Electricity"
  },
  {
   "name": "ZLD plant",
   "auxiliary": "Yes",
   "description": "Zero liquid discharge effluent treatment",
   "input": "Effluent",
   "inputQty": "",
   "output": "Recovered water, salts",
   "outputQty": "",
   "waste": "",
   "utility": "Electricity"
  }
 ],
 "monthly": [
  {
   "month": "Apr",
   "kwh": "5629600",
   "gas": "991594.8",
   "l1": "38265",
   "l2": "26312",
   "l3": "10011"
  },
  {
   "month": "May",
   "kwh": "5033172",
   "gas": "1004698.8",
   "l1": "43536",
   "l2": "26172",
   "l3": "11104"
  },
  {
   "month": "Jun",
   "kwh": "6246298",
   "gas": "1001397.6",
   "l1": "40101",
   "l2": "26164",
   "l3": "10192"
  },
  {
   "month": "Jul",
   "kwh": "6906346",
   "gas": "1094486.4",
   "l1": "43190",
   "l2": "26928",
   "l3": "13248"
  },
  {
   "month": "Aug",
   "kwh": "6594480",
   "gas": "1037962.8",
   "l1": "40601",
   "l2": "27267",
   "l3": "13606"
  },
  {
   "month": "Sep",
   "kwh": "5969346",
   "gas": "1030377.6",
   "l1": "40184",
   "l2": "25297",
   "l3": "12155"
  },
  {
   "month": "Oct",
   "kwh": "5986283",
   "gas": "971661.6",
   "l1": "40857",
   "l2": "25697",
   "l3": "10269"
  },
  {
   "month": "Nov",
   "kwh": "6102390",
   "gas": "936986.4",
   "l1": "42129",
   "l2": "28752",
   "l3": "7253"
  },
  {
   "month": "Dec",
   "kwh": "5877962",
   "gas": "975996",
   "l1": "44671",
   "l2": "24253",
   "l3": "5843"
  },
  {
   "month": "Jan",
   "kwh": "5992682",
   "gas": "974962.8",
   "l1": "43066",
   "l2": "27295",
   "l3": "6924"
  },
  {
   "month": "Feb",
   "kwh": "5364886",
   "gas": "851482.8",
   "l1": "33563",
   "l2": "24058",
   "l3": "6831"
  },
  {
   "month": "Mar",
   "kwh": "6075578",
   "gas": "993661.2",
   "l1": "47203",
   "l2": "29030",
   "l3": "6401"
  }
 ],
 "sources": [
  {
   "name": "Grid electricity",
   "category": "grid",
   "unit": "kWh",
   "qty": "",
   "gcv": "860",
   "ef": "",
   "efSource": "Set by the website from the financial year (CEA)",
   "rate": "8.1",
   "qtyPower": "",
   "qtyProcess": "",
   "qtyRaw": ""
  },
  {
   "name": "RLNG",
   "category": "gas",
   "unit": "SCM",
   "qty": "",
   "gcv": "10000",
   "ef": "2.349",
   "efSource": "Source audit report (XYZ Company, FY 2024-25), Table 4: 0.2349 gCO2/kcal x 10,000 kcal/SCM (GCV 10,000 kcal/SCM)",
   "rate": "39.127",
   "qtyPower": "0",
   "qtyProcess": "",
   "qtyRaw": "0"
  },
  {
   "name": "Diesel",
   "category": "liquid",
   "unit": "L",
   "qty": "18920",
   "gcv": "9196",
   "ef": "2.99",
   "efSource": "Source audit report (XYZ Company, FY 2024-25), Table 4: 0.3251 gCO2/kcal x 9,196 kcal/L",
   "rate": "90",
   "qtyPower": "",
   "qtyProcess": "",
   "qtyRaw": "0"
  }
 ],
 "machines": [
  {
   "name": "Pickling line",
   "line": "Pickling",
   "kwh": "3667141",
   "gas": "0"
  },
  {
   "name": "Cold rolling mill",
   "line": "Mill",
   "kwh": "34117302",
   "gas": "0"
  },
  {
   "name": "CGL line incl. furnace",
   "line": "CGL",
   "kwh": "27202456",
   "gas": "6249348"
  },
  {
   "name": "CCL line incl. ovens",
   "line": "CCL",
   "kwh": "4775016",
   "gas": "1778616"
  },
  {
   "name": "ARP",
   "line": "Utility",
   "kwh": "0",
   "gas": "2342012.4"
  },
  {
   "name": "Boiler",
   "line": "Utility",
   "kwh": "0",
   "gas": "1490479.2"
  },
  {
   "name": "Utilities and others (balance)",
   "line": "Utility",
   "kwh": "2017110",
   "gas": "0"
  }
 ],
 "motors": [
  {
   "name": "Pickling rinse tank-1",
   "rated": "7.5",
   "active": "5.96",
   "efficiency": "88"
  },
  {
   "name": "Pickling rinse tank-2",
   "rated": "7.5",
   "active": "6.41",
   "efficiency": "88"
  },
  {
   "name": "Pickling rinse tank-3",
   "rated": "7.5",
   "active": "6.43",
   "efficiency": "88"
  },
  {
   "name": "Pickling rinse tank-4",
   "rated": "7.5",
   "active": "6.5",
   "efficiency": "88"
  },
  {
   "name": "Pickling rinse tank-5",
   "rated": "7.5",
   "active": "6.41",
   "efficiency": "88"
  },
  {
   "name": "Acid tank-1",
   "rated": "15",
   "active": "10.93",
   "efficiency": "89"
  },
  {
   "name": "Acid tank-2",
   "rated": "15",
   "active": "11.44",
   "efficiency": "89"
  },
  {
   "name": "Acid tank-3",
   "rated": "15",
   "active": "11.67",
   "efficiency": "89"
  },
  {
   "name": "Acid tank-4",
   "rated": "15",
   "active": "11.71",
   "efficiency": "89"
  },
  {
   "name": "Up pass blower",
   "rated": "90",
   "active": "69.69",
   "efficiency": "92"
  },
  {
   "name": "Compressor 6 motor",
   "rated": "132",
   "active": "129.1",
   "efficiency": "93"
  },
  {
   "name": "Cooling tower pump motor no 4",
   "rated": "200",
   "active": "146.99",
   "efficiency": "93"
  }
 ],
 "oven": {
  "name": "Boiler-1 (RLNG fired)",
  "c": "74",
  "h": "25",
  "o": "0.1",
  "s": "0",
  "moisture": "0",
  "gcv": "9600",
  "o2": "4.2",
  "co": "0.0033",
  "co2": "9.4",
  "flueT": "191",
  "ambT": "38",
  "humidity": "0.02",
  "surface": "0.5",
  "openings": "0",
  "other": "0",
  "benchmark": "85"
 },
 "power": {
  "kw": "650.46",
  "pfOld": "0.98",
  "pfNew": "0.99",
  "voltage": "420",
  "current": "909.1",
  "demand": "15000",
  "solar": "0"
 },
 "pm": {
  "machine": "Incomer-1 (logged 13:00 to 17:20)",
  "hours": "4.33",
  "ul": "3.5",
  "ll": "2.2",
  "readings": [
   {
    "time": "13:00",
    "current": "3.11",
    "kw": "2.24",
    "pf": "1.00",
    "vthd": "1.70",
    "ithd": "2.77",
    "voltage": "415"
   },
   {
    "time": "13:10",
    "current": "2.51",
    "kw": "1.80",
    "pf": "1.00",
    "vthd": "1.73",
    "ithd": "3.30",
    "voltage": "415"
   },
   {
    "time": "13:20",
    "current": "3.05",
    "kw": "2.19",
    "pf": "1.00",
    "vthd": "1.57",
    "ithd": "2.80",
    "voltage": "415"
   },
   {
    "time": "13:30",
    "current": "2.89",
    "kw": "2.08",
    "pf": "1.00",
    "vthd": "1.53",
    "ithd": "2.83",
    "voltage": "415"
   },
   {
    "time": "13:40",
    "current": "2.6",
    "kw": "1.87",
    "pf": "1.00",
    "vthd": "1.87",
    "ithd": "3.10",
    "voltage": "415"
   },
   {
    "time": "13:50",
    "current": "2.66",
    "kw": "1.91",
    "pf": "1.00",
    "vthd": "1.87",
    "ithd": "3.17",
    "voltage": "415"
   },
   {
    "time": "14:00",
    "current": "2.77",
    "kw": "1.99",
    "pf": "1.00",
    "vthd": "1.70",
    "ithd": "3.13",
    "voltage": "415"
   },
   {
    "time": "14:10",
    "current": "2.21",
    "kw": "1.59",
    "pf": "1.00",
    "vthd": "1.93",
    "ithd": "3.67",
    "voltage": "415"
   },
   {
    "time": "14:20",
    "current": "2.29",
    "kw": "1.65",
    "pf": "1.00",
    "vthd": "1.97",
    "ithd": "3.60",
    "voltage": "415"
   },
   {
    "time": "14:30",
    "current": "2.49",
    "kw": "1.79",
    "pf": "1.00",
    "vthd": "1.90",
    "ithd": "3.40",
    "voltage": "415"
   },
   {
    "time": "14:40",
    "current": "2.15",
    "kw": "1.55",
    "pf": "1.00",
    "vthd": "2.00",
    "ithd": "3.73",
    "voltage": "415"
   },
   {
    "time": "14:50",
    "current": "2.51",
    "kw": "1.80",
    "pf": "1.00",
    "vthd": "1.73",
    "ithd": "3.27",
    "voltage": "415"
   },
   {
    "time": "15:00",
    "current": "3.23",
    "kw": "2.32",
    "pf": "1.00",
    "vthd": "1.60",
    "ithd": "2.87",
    "voltage": "415"
   },
   {
    "time": "15:10",
    "current": "3.16",
    "kw": "2.27",
    "pf": "1.00",
    "vthd": "1.60",
    "ithd": "2.90",
    "voltage": "415"
   },
   {
    "time": "15:20",
    "current": "2.7",
    "kw": "1.94",
    "pf": "1.00",
    "vthd": "1.83",
    "ithd": "3.27",
    "voltage": "415"
   },
   {
    "time": "15:30",
    "current": "3.72",
    "kw": "2.67",
    "pf": "1.00",
    "vthd": "1.37",
    "ithd": "2.57",
    "voltage": "415"
   },
   {
    "time": "15:40",
    "current": "2.89",
    "kw": "2.08",
    "pf": "1.00",
    "vthd": "1.63",
    "ithd": "3.20",
    "voltage": "415"
   },
   {
    "time": "15:50",
    "current": "2.91",
    "kw": "2.09",
    "pf": "1.00",
    "vthd": "1.53",
    "ithd": "3.10",
    "voltage": "415"
   },
   {
    "time": "16:00",
    "current": "3.41",
    "kw": "2.45",
    "pf": "1.00",
    "vthd": "1.33",
    "ithd": "2.47",
    "voltage": "415"
   },
   {
    "time": "16:10",
    "current": "2.23",
    "kw": "1.60",
    "pf": "1.00",
    "vthd": "2.03",
    "ithd": "3.67",
    "voltage": "415"
   },
   {
    "time": "16:20",
    "current": "2.95",
    "kw": "2.12",
    "pf": "1.00",
    "vthd": "1.83",
    "ithd": "3.10",
    "voltage": "415"
   },
   {
    "time": "16:30",
    "current": "3.07",
    "kw": "2.21",
    "pf": "1.00",
    "vthd": "1.60",
    "ithd": "3.17",
    "voltage": "415"
   },
   {
    "time": "16:40",
    "current": "3.06",
    "kw": "2.20",
    "pf": "1.00",
    "vthd": "1.60",
    "ithd": "3.00",
    "voltage": "415"
   },
   {
    "time": "16:50",
    "current": "2.46",
    "kw": "1.77",
    "pf": "1.00",
    "vthd": "1.83",
    "ithd": "3.57",
    "voltage": "415"
   },
   {
    "time": "17:00",
    "current": "2.84",
    "kw": "2.04",
    "pf": "1.00",
    "vthd": "1.87",
    "ithd": "3.20",
    "voltage": "415"
   },
   {
    "time": "17:10",
    "current": "2.42",
    "kw": "1.74",
    "pf": "1.00",
    "vthd": "1.80",
    "ithd": "3.57",
    "voltage": "415"
   },
   {
    "time": "17:20",
    "current": "3.33",
    "kw": "2.39",
    "pf": "1.00",
    "vthd": "1.40",
    "ithd": "2.63",
    "voltage": "415"
   }
  ]
 },
 "encon": [
  {
   "title": "Air pre-heater on boiler: stack 185 to 110 deg C",
   "category": "Short",
   "equipment": "Boiler",
   "existing": "No heat recovery; stack 165-185 deg C",
   "proposed": "Air pre-heater; 1% efficiency per 22 deg C drop",
   "elecKwh": "",
   "thermalQty": "50825.63",
   "thermalUom": "SCM",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "11.60",
   "issues": "OEM consent; ESCO possible",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Online O2 monitoring on boiler and fuel switch to briquettes",
   "category": "Short",
   "equipment": "Boiler",
   "existing": "No online O2 monitoring",
   "proposed": "Online O2 control; 8% fuel saving assumed",
   "elecKwh": "",
   "thermalQty": "119239.09",
   "thermalUom": "SCM",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "35.00",
   "issues": "Fuel switch on ESCO basis",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Chiller monitoring and separate cooling tower",
   "category": "Long",
   "equipment": "Chillers (3 x 189 TR)",
   "existing": "Condenser water inlet 36 deg C, no monitoring",
   "proposed": "Monitoring and dedicated cooling tower; 2% saving",
   "elecKwh": "60480",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "35.00",
   "issues": "",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Chiller plant automation and optimisation",
   "category": "Mid",
   "equipment": "Chillers (3 x 189 TR)",
   "existing": "No optimisation or automation",
   "proposed": "Chiller plant optimisation; 12% saving",
   "elecKwh": "362880",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "60.00",
   "issues": "",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Replace 30 old split ACs with 5-star ACs",
   "category": "Mid",
   "equipment": "Split ACs (1.5 TR)",
   "existing": "Measured 1.8 kW/TR",
   "proposed": "5-star ACs at 1.2 kW/TR",
   "elecKwh": "151200",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "13.50",
   "issues": "Number of ACs decided by management",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Retractable cover on CGL molten zinc pot",
   "category": "Short",
   "equipment": "CGL zinc pot (450 deg C)",
   "existing": "Open pot, radiation loss 390,729 kWh/yr",
   "proposed": "Motorised cover on 1.5 m x 2.5 m; 90% loss cut",
   "elecKwh": "351655.66",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "20.00",
   "issues": "Special design; safety and operations input",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Insulate chiller pipe",
   "category": "Short",
   "equipment": "Chiller pipe (0.4 m dia, 2.3 m)",
   "existing": "Uninsulated, surface 15 deg C",
   "proposed": "Proper insulation; 90% loss cut",
   "elecKwh": "8029.76",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "0.30",
   "issues": "",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Replace 12 standard motors with IE3 motors",
   "category": "Mid",
   "equipment": "12 measured motors (423.25 kW)",
   "existing": "Standard efficiency motors",
   "proposed": "IE3 motors; 4% saving",
   "elecKwh": "142212.83",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "12.50",
   "issues": "",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "CGL furnace burner tuning and online O2 control",
   "category": "Short",
   "equipment": "CGL furnace",
   "existing": "CO 1848 ppm, O2 5.9%, burners not tuned",
   "proposed": "Online burner control, excess air 5-7%; 2% saving",
   "elecKwh": "",
   "thermalQty": "124986.96",
   "thermalUom": "SCM",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "11.00",
   "issues": "Regular tuning contract",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Intelligent flow controller on centrifugal compressor",
   "category": "Mid",
   "equipment": "Compressor (4000 CFM, 680 kW)",
   "existing": "No demand-side flow control",
   "proposed": "IFC; 6% saving",
   "elecKwh": "319099.63",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "30.00",
   "issues": "Detailed study needed",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "ISO 50001 energy management system",
   "category": "Short",
   "equipment": "Whole plant",
   "existing": "No energy cell",
   "proposed": "EnMS; 1% saving",
   "elecKwh": "717980.4",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "8.00",
   "issues": "Energy management expert needed initially",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "VFD on CGL down pass cooling blowers",
   "category": "Short",
   "equipment": "3 x 90 kW blowers",
   "existing": "Fixed speed",
   "proposed": "VFD; 6 kW reduction per motor",
   "elecKwh": "155520",
   "thermalQty": "",
   "thermalUom": "",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "9.00",
   "issues": "",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  },
  {
   "title": "Insulate CGL furnace tunnel (skin 70-80 deg C)",
   "category": "Short",
   "equipment": "CGL furnace tunnel",
   "existing": "Skin 70-80 deg C",
   "proposed": "Better insulation or refractory; 80% loss cut",
   "elecKwh": "",
   "thermalQty": "42872.51",
   "thermalUom": "SCM",
   "thermalGcv": "",
   "thermalEf": "",
   "elecRate": "",
   "thermalRate": "",
   "investment": "3.30",
   "issues": "Confirm with 6 months of readings",
   "status": "accepted",
   "origin": "Source audit report (XYZ Company, FY 2024-25)"
  }
 ],
 "lca": {
  "goal": "Estimate the energy-related carbon footprint of finished coated coil",
  "scope": "On-site fuel combustion (RLNG, diesel) and purchased grid electricity",
  "boundary": "Gate-to-gate energy; upstream HR coil, zinc, paint and transport excluded",
  "unit": "1 MT of saleable coated coil"
 },
 "quality": "Data from the source audit report (XYZ Company, FY 2024-25; accredited energy auditor, name withheld). Assumptions: saleable output = CGL output 3,17,225 MT; boiler flue gas CO2 9.4% estimated; boiler benchmark 85%; target PF 0.99; maintenance UL 3.5 A, LL 2.2 A. DUMMY values (not in report): year established, rated capacity, baseline, diesel price, contract demand, motor efficiency 88%, instrument range/accuracy/calibration, process input and scrap quantities, logger kW (calculated from current).",
 "enclosures": [
  {
   "name": "Source audit report (XYZ Company, FY 2024-25)",
   "reference": "Source audit report (XYZ Company, FY 2024-25)",
   "remark": "Source of all data"
  },
  {
   "name": "Electricity bills FY 2024-25",
   "reference": "",
   "remark": "Not attached to report"
  },
  {
   "name": "Instrument calibration certificates",
   "reference": "",
   "remark": "Not attached to report"
  }
 ]
}

const blank = { diesel: '', lpg: '', fo: '', coal: '' }
const FLOW = { 'Pickling line': 0, 'Cold rolling mill': 1, 'CGL (continuous galvanizing line)': 2, 'CCL (colour coating line)': 3 }
const flow = REPORT.processes.filter((p) => p.name in FLOW)
const mfa = { 'Pickling line': flow[0], 'Cold rolling mill': flow[1], 'CGL line incl. furnace': flow[2], 'CCL line incl. ovens': flow[3] }

// Same shape as SAMPLE; keys the report does not cover stay empty.
export const SAMPLE_XYZ = {
  ...SAMPLE,
  ...REPORT,
  meta: { ...REPORT.meta, sample: false, xyz: true },
  instruments: REPORT.instruments.map((i) => ({ ...i, range: `${i.range} (DUMMY)`, accuracy: `${i.accuracy} (DUMMY)`, calibration: `${i.calibration} (DUMMY)` })),
  processes: REPORT.processes.map((p) => (p.name in FLOW ? { ...p, description: `${p.description}. Input and scrap quantities: DUMMY (yield assumed); good output: report` } : p)),
  framework: SAMPLE.framework,
  monthly: REPORT.monthly.map((m) => ({ ...blank, ...m })),
  sources: REPORT.sources.map((s) => ({ ...s, efSource: s.name === 'Diesel' ? `${s.efSource}; price Rs 90/L is DUMMY` : s.efSource, monthKey: { 'Grid electricity': 'kwh', RLNG: 'gas' }[s.name] ?? '', status: 'Standard default' })),
  machines: REPORT.machines.map((m) => {
    const p = mfa[m.name]
    return { ...m, mfaIn: p?.inputQty ?? '', mfaOut: p?.outputQty ?? '', mfaWaste: p ? String(Number(p.inputQty) - Number(p.outputQty)) : '', lifeStage: 'Active Use & Operation', nineR: '' }
  }),
  scope3: [], previous: [],
  // Circularity: all DUMMY (the report has no reuse or returns data). The boiler row (under-used, no reuse calculation) is left out.
  secondLife: [
  { name: 'Pickling rinse tank-1 motor', rated: '7.5', age: '12', condition: 'Good', status: 'Being replaced', oldEff: '88', newEff: '91', duty: 'Standby rinse pump', hours: '500', load: '79', embodied: '300', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '8000', scrapValue: '', refrigerant: 'No' },
  { name: 'Pickling rinse tank-2 motor', rated: '7.5', age: '12', condition: 'Good', status: 'Being replaced', oldEff: '88', newEff: '91', duty: 'Standby rinse pump', hours: '500', load: '85', embodied: '300', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '8000', scrapValue: '', refrigerant: 'No' },
  { name: 'Pickling rinse tank-3 motor', rated: '7.5', age: '12', condition: 'Fair', status: 'Being replaced', oldEff: '88', newEff: '91', duty: 'Spare (store)', hours: '200', load: '86', embodied: '300', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '6000', scrapValue: '', refrigerant: 'No' },
  { name: 'Pickling rinse tank-4 motor', rated: '7.5', age: '12', condition: 'Fair', status: 'Being replaced', oldEff: '88', newEff: '91', duty: 'Spare (store)', hours: '200', load: '87', embodied: '300', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '6000', scrapValue: '', refrigerant: 'No' },
  { name: 'Pickling rinse tank-5 motor', rated: '7.5', age: '12', condition: 'Poor', status: 'Being replaced', oldEff: '88', newEff: '91', duty: 'None', hours: '0', load: '85', embodied: '300', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '', scrapValue: '', refrigerant: 'No' },
  { name: 'Acid tank-1 motor', rated: '15', age: '10', condition: 'Good', status: 'Being replaced', oldEff: '89', newEff: '92', duty: 'Standby scrubber fan', hours: '800', load: '73', embodied: '600', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '15000', scrapValue: '', refrigerant: 'No' },
  { name: 'Acid tank-2 motor', rated: '15', age: '10', condition: 'Good', status: 'Being replaced', oldEff: '89', newEff: '92', duty: 'Continuous duty transfer pump', hours: '7000', load: '76', embodied: '600', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '15000', scrapValue: '', refrigerant: 'No' },
  { name: 'Acid tank-3 motor', rated: '15', age: '10', condition: 'Good', status: 'Being replaced', oldEff: '89', newEff: '92', duty: 'Continuous duty transfer pump', hours: '7000', load: '78', embodied: '600', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '', scrapValue: '', refrigerant: 'No' },
  { name: 'Acid tank-4 motor', rated: '15', age: '10', condition: 'Fair', status: 'Being replaced', oldEff: '89', newEff: '92', duty: 'Spare (store)', hours: '200', load: '78', embodied: '600', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '12000', scrapValue: '', refrigerant: 'No' },
  { name: 'Up pass blower motor', rated: '90', age: '8', condition: 'Good', status: 'Being replaced', oldEff: '92', newEff: '95', duty: 'Standby blower', hours: '1000', load: '77', embodied: '3600', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '120000', scrapValue: '', refrigerant: 'No' },
  { name: 'Compressor 6 motor', rated: '132', age: '8', condition: 'Good', status: 'Being replaced', oldEff: '93', newEff: '95.5', duty: 'Standby compressor', hours: '600', load: '98', embodied: '5280', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '200000', scrapValue: '', refrigerant: 'No' },
  { name: 'Cooling tower pump motor no 4', rated: '200', age: '9', condition: 'Fair', status: 'Being replaced', oldEff: '93', newEff: '95.5', duty: 'Continuous fire-water booster', hours: '8000', load: '73', embodied: '8000', embodiedSource: 'DUMMY: 40 kg CO2e per rated kW; all values in this row are DUMMY except rated kW and load %', resale: '250000', scrapValue: '', refrigerant: 'No' },
  { name: 'Split AC units (30 nos, 1.5 TR)', rated: '2.7', age: '11', condition: 'Fair', status: 'Being replaced', oldEff: '49', newEff: '75', duty: 'Office cooling', hours: '3000', load: '100', embodied: '150', embodiedSource: 'DUMMY: all values in this row are DUMMY', resale: '5000', scrapValue: '', refrigerant: 'Yes' },
  ],
  returns: [
  { material: 'HR coil', total: '507516', returned: '5000', from: 'Customers (rejected / returned coil, re-pickled)', use: 'Reused directly at this plant', virginEf: '2.3', virginSource: 'DUMMY: replace with supplier EPD', returnedEf: '0.25', returnedSource: 'DUMMY', tkm: '1000000', transportEf: '0.1', evidence: 'WB-XYZ-DUMMY-001' },
  { material: 'Coated sheet offcuts', total: '8000', returned: '8000', from: 'Roofing fabricators (offcuts)', use: 'Sent to another plant for remelting', virginEf: '2.3', virginSource: 'DUMMY', returnedEf: '0.4', returnedSource: 'DUMMY', tkm: '1600000', transportEf: '0.1', evidence: 'WB-XYZ-DUMMY-002' },
  ],
  template: { name: '', text: '' }, ai: null, approval: null,
}
