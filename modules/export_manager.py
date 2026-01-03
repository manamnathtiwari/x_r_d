import plotly.graph_objects as go
import io
import logging

def generate_high_quality_export(data, options):
    """
    Generates a high-quality PNG image from plot data.
    
    Args:
        data (dict): Contains 'two_theta', 'intensity', 'filename'
        options (dict): Contains styling options (peaks, labeling, colors, user_text)
        
    Returns:
        bytes: The PNG image data
    """
    try:
        # Extract data
        two_theta = data.get('two_theta', [])
        intensity = data.get('intensity', [])
        
        # Normalize intensity
        max_intensity = max(intensity) if intensity else 1
        normalized_intensity = [(val / max_intensity) * 100 for val in intensity]
        
        # Styling options
        line_color = options.get('lineColor', 'blue')
        line_width = float(options.get('lineWidth', 2))
        
        # Create base trace
        trace = go.Scatter(
            x=two_theta,
            y=normalized_intensity,
            mode='lines',
            name='',
            line=dict(color=line_color, width=line_width),
            showlegend=False
        )
        
        # Annotations (Peaks + Sample Info)
        annotations = []
        
        # 1. Peak Annotations
        peaks = options.get('peaks', [])
        label_options = options.get('labelOptions', {})
        font_family = label_options.get('fontFamily', 'Arial')
        font_size = int(label_options.get('fontSize', 12))
        is_bold = label_options.get('isBold', False)
        is_italic = label_options.get('isItalic', False)
        label_color = label_options.get('color', 'black')
        
        font_weight = "bold" if is_bold else "normal"
        font_style = "italic" if is_italic else "normal"
        
        # Font dict for peaks - manually constructing weight/style not fully supported 
        # in standard plotly text font dict directly like CSS, but we can do basic setup.
        # Actually Plotly python uses HTML-like tags for bold/italic in text usually, 
        # or separate properties for some things.
        # For simplicity, we stick to standard font dict.
        
        for peak in peaks:
            if not peak.get('visible', True):
                continue
                
            pos = peak.get('position')
            val = peak.get('intensity')
            norm_val = (val / max_intensity) * 100
            
            label_text = peak.get('labelText', '')
            
            # Offsets
            x_offset = float(peak.get('xOffset', 0))
            y_offset = float(peak.get('yOffset', 3))
            
            # Add boldness via HTML if needed since 'weight' isn't a top-level font attr
            final_text = label_text
            if is_bold:
                final_text = f"<b>{final_text}</b>"
            if is_italic:
                final_text = f"<i>{final_text}</i>"
            
            annotations.append(dict(
                x=pos + x_offset,
                y=norm_val + y_offset,
                text=final_text,
                showarrow=False,
                font=dict(
                    family=font_family,
                    size=font_size,
                    color=label_color
                ),
                textangle=90,
                xanchor='center',
                yanchor='bottom'
            ))
            
        # 2. Sample Info Annotations
        sample_info = options.get('sampleInfo', {})
        sample_name = sample_info.get('sampleName', '')
        icsd_code = sample_info.get('icsdCode', '')
        legend_size = int(sample_info.get('fontSize', 14))
        legend_pos = sample_info.get('position', {'x': 0.75, 'y': 0.95})
        
        # We need shapes for the line indicator
        shapes = []
        
        if sample_name:
            # Line indicator
            shapes.append(dict(
                type='line',
                xref='paper', yref='paper',
                x0=legend_pos['x'] - 0.06, y0=legend_pos['y'] - 0.008,
                x1=legend_pos['x'] - 0.01, y1=legend_pos['y'] - 0.008,
                line=dict(color=line_color, width=line_width + 1)
            ))
            
            # Sample name text
            annotations.append(dict(
                x=legend_pos['x'],
                y=legend_pos['y'],
                xref='paper', yref='paper',
                text=f"<b>{sample_name}</b>",
                showarrow=False,
                font=dict(family='Arial', size=legend_size, color='black'),
                xanchor='left', yanchor='top', align='left'
            ))
            
        if icsd_code:
            annotations.append(dict(
                x=legend_pos['x'],
                y=legend_pos['y'] - 0.06,
                xref='paper', yref='paper',
                text=icsd_code,
                showarrow=False,
                font=dict(family='Arial', size=legend_size - 2, color='black'),
                xanchor='left', yanchor='top', align='left'
            ))

        # Create Layout
        layout = go.Layout(
            autosize=False,
            width=2400,   # High res width
            height=1800,  # High res height
            
            xaxis=dict(
                title='2θ (Degree)',
                showgrid=options.get('showGrid', False),
                showline=True,
                linewidth=2,
                linecolor='black',
                mirror=True,
                title_font=dict(size=30, family='Arial', color='black'), # Scaled up for high res
                tickfont=dict(size=24, family='Arial', color='black')
            ),
            yaxis=dict(
                title='Intensity (a.u.)',
                showgrid=options.get('showGrid', False),
                showline=True,
                linewidth=2,
                linecolor='black',
                mirror=True,
                title_font=dict(size=30, family='Arial', color='black'), # Scaled up
                tickfont=dict(size=24, family='Arial', color='black')
            ),
            plot_bgcolor='white',
            paper_bgcolor='white',
            annotations=annotations,
            shapes=shapes,
            margin=dict(l=100, r=100, t=50, b=100)
        )
        
        fig = go.Figure(data=[trace], layout=layout)
        
        # Generate image
        # scale=1 is enough because we set width/height to 2400x1800 (which is 3x 800x600)
        img_bytes = fig.to_image(format="png", scale=1)
        
        return img_bytes

    except Exception as e:
        logging.error(f"Export generation failed: {str(e)}")
        raise e
