import plotly.graph_objects as go
import io
try:
    fig = go.Figure(data=go.Scatter(x=[1, 2, 3], y=[4, 1, 2]))
    img_bytes = fig.to_image(format="png", width=1200, height=900, scale=3)
    print(f"Success! Generated {len(img_bytes)} bytes.")
except Exception as e:
    print(f"Error: {e}")
