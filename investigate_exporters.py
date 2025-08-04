from cadquery import exporters

print("--- Available export types: ---")
for export_type in dir(exporters.ExportTypes):
    if not export_type.startswith("_"):
        print(export_type)
